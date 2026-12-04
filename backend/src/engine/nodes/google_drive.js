export default {
  name: "google_drive",
  displayName: "Google Drive",
  description: "List, read, create, and search files in Google Drive",
  credentials: [
    {
      name: "googleOAuth",
      type: "oauth2",
      fields: [
        { name: "accessToken", type: "password", required: true, placeholder: "Google OAuth2 access token" },
      ],
    },
  ],
  actions: [
    {
      name: "listFiles",
      displayName: "List Files",
      fields: [
        { name: "query", type: "string", required: false, placeholder: "mimeType='application/pdf'", default: "" },
        { name: "pageSize", type: "string", required: false, placeholder: "10", default: "10" },
      ],
    },
    {
      name: "readFile",
      displayName: "Read File",
      fields: [
        { name: "fileId", type: "string", required: true, placeholder: "File ID from Drive URL" },
        { name: "exportMime", type: "select", required: false, options: ["", "text/plain", "text/csv", "application/pdf"], default: "" },
      ],
    },
    {
      name: "createFile",
      displayName: "Create File",
      fields: [
        { name: "name", type: "string", required: true, placeholder: "filename.pdf" },
        { name: "mimeType", type: "select", required: true, options: ["text/plain", "text/csv", "application/pdf", "image/png", "image/jpeg"], default: "text/plain" },
        { name: "content", type: "text", required: false, placeholder: "File content (for text/csv)" },
        { name: "base64Content", type: "text", required: false, placeholder: "Base64 content (for binary files)" },
        { name: "parentFolder", type: "string", required: false, placeholder: "Folder ID (optional)" },
      ],
    },
    {
      name: "search",
      displayName: "Search Files",
      fields: [
        { name: "query", type: "string", required: true, placeholder: "title contains 'report'", default: "" },
        { name: "pageSize", type: "string", required: false, placeholder: "10", default: "10" },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const token = credentials?.accessToken;
    if (!token) throw new Error("Google Drive requires an OAuth2 access token");

    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    const base = "https://www.googleapis.com/drive/v3";

    switch (params.action || context.inputs?.action || "listFiles") {
      case "listFiles": {
        const q = params.query ? `&q=${encodeURIComponent(params.query)}` : "";
        const res = await fetch(`${base}/files?pageSize=${params.pageSize || 10}&fields=files(id,name,mimeType,size,createdTime,webViewLink)${q}`, { headers });
        const json = await res.json();
        if (!res.ok) throw new Error(`Drive listFiles failed: ${json.error?.message || res.statusText}`);
        return { files: json.files };
      }

      case "readFile": {
        if (!params.fileId) throw new Error("fileId is required");
        
        // Helper to process response
        const processFileResponse = async (res, mime) => {
          if (!res.ok) throw new Error(`Drive readFile/export failed: ${res.statusText}`);
          const contentType = res.headers.get("content-type") || mime || "";
          if (contentType.includes("pdf")) {
            const arrayBuf = await res.arrayBuffer();
            const buffer = Buffer.from(arrayBuf);
            const { extractPdfText } = await import("../pdfExtractor.js");
            try {
              const { text } = extractPdfText(buffer);
              return { content: text, type: "pdf_extracted" };
            } catch (err) {
              return { error: "Failed to extract text from PDF: " + err.message };
            }
          }
          return { content: await res.text() };
        };

        if (params.exportMime) {
          const res = await fetch(`${base}/files/${params.fileId}/export?mimeType=${encodeURIComponent(params.exportMime)}`, { headers });
          const processed = await processFileResponse(res, params.exportMime);
          return { ...processed, fileId: params.fileId, mimeType: params.exportMime };
        }
        const res = await fetch(`${base}/files/${params.fileId}?alt=media`, { headers });
        const processed = await processFileResponse(res);
        return { ...processed, fileId: params.fileId };
      }

      case "createFile": {
        const metadata = { name: params.name, mimeType: params.mimeType };
        if (params.parentFolder) metadata.parents = [params.parentFolder];

        const form = new FormData();
        form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
        const contentBlob = params.base64Content
          ? Uint8Array.from(atob(params.base64Content), (c) => c.charCodeAt(0))
          : new TextEncoder().encode(params.content || "");
        form.append("file", new Blob([contentBlob], { type: params.mimeType }));

        const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
        const json = await res.json();
        if (!res.ok) throw new Error(`Drive createFile failed: ${json.error?.message || res.statusText}`);
        return { file: json };
      }

      case "search": {
        const q = params.query ? `&q=${encodeURIComponent(params.query)}` : "";
        const res = await fetch(`${base}/files?pageSize=${params.pageSize || 10}&fields=files(id,name,mimeType,size,createdTime,webViewLink)${q}`, { headers });
        const json = await res.json();
        if (!res.ok) throw new Error(`Drive search failed: ${json.error?.message || res.statusText}`);
        return { files: json.files };
      }

      default:
        throw new Error(`Unknown action: ${params.action}`);
    }
  },
};
