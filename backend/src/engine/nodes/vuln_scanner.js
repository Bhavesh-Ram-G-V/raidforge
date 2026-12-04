/**
 * Vuln Scanner Node
 *
 * Sends a URL to your vulnerability scanner web app (e.g. http://localhost:5000/scan)
 * and receives a PDF report back as a base64 string.
 *
 * The PDF base64 data is stored in the output as `pdfBase64` and can be referenced
 * in downstream nodes with: {{outputs.<nodeId>.pdfBase64}}
 *
 * Default API contract (matches common patterns — adjust scannerUrl to your app):
 *   POST <scannerUrl>
 *   Body: { "url": "<targetUrl>" }
 *   Response: binary PDF (Content-Type: application/pdf)
 *             OR JSON { "reportUrl": "http://..." }  (also supported)
 */

export default {
  name: "vuln_scanner",
  displayName: "Vuln Scanner",
  description: "Sends a URL to your vulnerability scanner and gets a PDF report back",
  hasTarget: true,
  hasSource: true,
  credentials: [],
  actions: [
    {
      name: "scan",
      displayName: "Scan URL",
      fields: [
        {
          name: "scannerUrl",
          type: "string",
          required: true,
          placeholder: "http://scanner:5000/scan",
          description: "The base URL of your vulnerability scanner web app",
        },
        {
          name: "targetUrl",
          type: "string",
          required: true,
          placeholder: "{{payload.text}}",
          description:
            "The URL to scan. Use {{payload.text}} to pull from the Telegram trigger.",
        },
        {
          name: "requestMethod",
          type: "select",
          required: false,
          options: ["POST", "GET"],
          default: "POST",
          description: "HTTP method to call your scanner with",
        },
        {
          name: "requestBodyField",
          type: "string",
          required: false,
          placeholder: "url",
          default: "url",
          description: "The JSON field name your scanner expects for the target URL (e.g. 'url')",
        },
        {
          name: "timeoutSeconds",
          type: "string",
          required: false,
          placeholder: "120",
          default: "120",
          description: "Max seconds to wait for the scanner to respond",
        },
      ],
    },
  ],

  async execute(context, params) {
    const {
      scannerUrl,
      targetUrl,
      requestMethod = "POST",
      requestBodyField = "url",
      timeoutSeconds = "120",
    } = params;

    if (!scannerUrl) throw new Error("Vuln Scanner: scannerUrl is required");
    if (!targetUrl) throw new Error("Vuln Scanner: targetUrl is required. Use {{payload.text}} to get it from the Telegram trigger.");

    const trimmedTargetUrl = targetUrl.trim();
    const timeoutMs = parseInt(timeoutSeconds, 10) * 1000 || 120000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response;
    try {
      const fetchUrl = new URL(scannerUrl);
      const fetchOptions = {
        method: requestMethod.toUpperCase(),
        headers: {},
        signal: controller.signal,
      };

      if (requestMethod.toUpperCase() === "GET") {
        fetchUrl.searchParams.append(requestBodyField, trimmedTargetUrl);
      } else {
        fetchOptions.headers["Content-Type"] = "application/json";
        fetchOptions.body = JSON.stringify({ [requestBodyField]: trimmedTargetUrl });
      }

      const url = fetchUrl.toString();

      response = await fetch(url, fetchOptions);
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Vuln Scanner returned HTTP ${response.status}: ${errText}`);
    }

    const contentType = response.headers.get("content-type") || "";

    // Case 1: Scanner returns binary PDF directly
    if (contentType.includes("application/pdf")) {
      const buffer = await response.arrayBuffer();
      const pdfBase64 = Buffer.from(buffer).toString("base64");
      return {
        success: true,
        targetUrl,
        pdfBase64,
        fileSizeBytes: buffer.byteLength,
        contentType: "application/pdf",
      };
    }

    // Case 2: Scanner returns JSON with scan results
    if (contentType.includes("application/json")) {
      const json = await response.json();

      if (json.reportUrl) {
        const pdfResponse = await fetch(json.reportUrl);
        const buffer = await pdfResponse.arrayBuffer();
        const pdfBase64 = Buffer.from(buffer).toString("base64");
        return {
          success: true,
          targetUrl,
          pdfBase64,
          fileSizeBytes: buffer.byteLength,
          contentType: "application/pdf",
          reportUrl: json.reportUrl,
          rawResponse: json,
        };
      }

      // JSON scan results — automatically generate PDF via /download-report
      const downloadUrl = scannerUrl.replace(/\/scan\/?$/, "/download-report");
      const downloadResponse = await fetch(downloadUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl, scan_result: json }),
      });

      if (downloadResponse.ok && downloadResponse.headers.get("content-type")?.includes("application/pdf")) {
        const buffer = await downloadResponse.arrayBuffer();
        const pdfBase64 = Buffer.from(buffer).toString("base64");
        return {
          success: true,
          targetUrl,
          pdfBase64,
          fileSizeBytes: buffer.byteLength,
          contentType: "application/pdf",
          rawResponse: json,
        };
      }

      return {
        success: true,
        targetUrl,
        pdfBase64: null,
        rawResponse: json,
        warning: "Scanner returned JSON but PDF generation failed. Check your scanner's /download-report endpoint.",
      };
    }

    // Case 3: Unknown — return as text
    const text = await response.text();
    return {
      success: false,
      targetUrl,
      pdfBase64: null,
      rawResponse: text,
      warning: `Unexpected Content-Type: ${contentType}`,
    };
  },
};
