import { extractPdfText } from "../pdfExtractor.js";

// ─── Content-type helpers ──────────────────────────────────────────────────────

function getContentCategory(contentType = "") {
  const ct = contentType.toLowerCase().split(";")[0].trim();
  if (ct === "application/pdf")                                        return "pdf";
  if (ct.startsWith("image/"))                                         return "image";
  if (ct.startsWith("audio/") || ct.startsWith("video/"))             return "binary";
  if (ct === "application/zip" || ct === "application/octet-stream")   return "binary";
  if (ct.includes("json"))                                             return "json";
  if (ct.startsWith("text/"))                                          return "text";
  return "binary";
}

export default {
  name: "http",
  displayName: "HTTP Request",
  description: "Make an HTTP request to any API. Supports JSON, text, HTML, and PDFs (text is extracted automatically).",
  credentials: [
    {
      name: "httpAuth",
      type: "apiKey",
      fields: [
        { name: "apiKey",      type: "password", required: false, placeholder: "API key or Bearer token" },
        { name: "headerName",  type: "string",   required: false, default: "Authorization", placeholder: "Authorization" },
        { name: "headerValue", type: "string",   required: false, placeholder: "Bearer sk-... or just the token" },
      ],
    },
  ],
  actions: [
    {
      name: "request",
      displayName: "Send Request",
      fields: [
        { name: "method",  type: "select", required: true,  options: ["GET", "POST", "PUT", "PATCH", "DELETE"], default: "GET" },
        { name: "url",     type: "string", required: true,  placeholder: "https://api.example.com/data" },
        { name: "headers", type: "json",   required: false, placeholder: '{"Authorization": "Bearer ..."}' },
        { name: "body",    type: "json",   required: false, placeholder: '{"key": "value"}' },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const { method = "GET", url, headers = {}, body } = params;
    if (!url) throw new Error("HTTP node requires a URL");

    // ── Build headers ────────────────────────────────────────────────────────
    let parsedHeaders = headers;
    if (typeof headers === "string") {
      try { parsedHeaders = JSON.parse(headers); } catch { parsedHeaders = {}; }
    }

    if (credentials) {
      if (credentials.headerValue) {
        parsedHeaders[credentials.headerName || "Authorization"] = credentials.headerValue;
      } else if (credentials.apiKey) {
        parsedHeaders["Authorization"] = `Bearer ${credentials.apiKey}`;
      }
    }

    // ── Build body ───────────────────────────────────────────────────────────
    let parsedBody = body;
    if (body && typeof body === "string") {
      try { parsedBody = JSON.parse(body); } catch { /* use raw string */ }
    }

    const fetchOptions = {
      method,
      headers: { "Content-Type": "application/json", ...parsedHeaders },
    };
    if (!["GET", "HEAD"].includes(method)) {
      fetchOptions.body = JSON.stringify(parsedBody);
    }

    // ── Fetch ────────────────────────────────────────────────────────────────
    const response = await fetch(url, fetchOptions);
    const contentType = response.headers.get("content-type") || "";
    const category = getContentCategory(contentType);

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new Error(`HTTP Request failed with status ${response.status} ${response.statusText}: ${errText}`);
    }

    // ── Parse response by content type ───────────────────────────────────────
    let data;
    let extractedText = null;

    if (category === "pdf") {
      // Read raw bytes, extract text with zero-dependency PDF parser
      const arrayBuf = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      try {
        const { text, numPages } = extractPdfText(buffer);
        extractedText = text;
        data = {
          type: "pdf",
          text,
          numPages,
        };
      } catch (e) {
        throw new Error(`PDF extraction failed: ${e.message}`);
      }

    } else if (category === "image" || category === "binary") {
      // Return as base64 so downstream nodes (e.g. AI vision) can use it
      const arrayBuf = await response.arrayBuffer();
      const base64 = Buffer.from(arrayBuf).toString("base64");
      data = {
        type: category,
        contentType,
        base64,
        byteLength: arrayBuf.byteLength,
      };

    } else {
      // JSON or text/HTML — existing behaviour
      const text = await response.text();
      try { data = JSON.parse(text); } catch { data = text; }
    }

    return {
      status: response.status,
      statusText: response.statusText,
      contentType,
      headers: Object.fromEntries(response.headers),
      data,
      // Convenience shortcut: always plain text regardless of source type.
      // PDFs → extracted text, JSON → stringified, text/HTML → raw string
      text: extractedText
        ?? (typeof data === "string" ? data : JSON.stringify(data)),
    };
  },
};
