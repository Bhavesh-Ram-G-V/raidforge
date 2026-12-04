export default {
  name: "google_docs",
  displayName: "Google Docs",
  description: "Read, create, and update Google Docs documents",
  hasTarget: true,
  hasSource: true,
  credentials: [
    {
      name: "googleOAuth",
      type: "oauth2",
      fields: [
        {
          name: "accessToken",
          type: "password",
          required: true,
          placeholder: "Google OAuth2 access token (or connect via Google Auth)",
        },
      ],
    },
  ],
  actions: [
    {
      name: "readDocument",
      displayName: "Read Document",
      fields: [
        {
          name: "documentId",
          type: "string",
          required: true,
          placeholder: "Document ID from the Google Docs URL",
        },
      ],
    },
    {
      name: "createDocument",
      displayName: "Create Document",
      fields: [
        {
          name: "title",
          type: "string",
          required: true,
          placeholder: "My New Document",
        },
        {
          name: "content",
          type: "text",
          required: false,
          placeholder: "Initial document content",
        },
      ],
    },
    {
      name: "appendText",
      displayName: "Append Text",
      fields: [
        {
          name: "documentId",
          type: "string",
          required: true,
          placeholder: "Document ID from the Google Docs URL",
        },
        {
          name: "text",
          type: "text",
          required: true,
          placeholder: "Text to append to the document",
        },
      ],
    },
    {
      name: "replaceText",
      displayName: "Replace Text",
      fields: [
        {
          name: "documentId",
          type: "string",
          required: true,
          placeholder: "Document ID from the Google Docs URL",
        },
        {
          name: "findText",
          type: "string",
          required: true,
          placeholder: "Text to find and replace",
        },
        {
          name: "replaceText",
          type: "string",
          required: true,
          placeholder: "Replacement text",
        },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const token = credentials?.accessToken;
    if (!token) throw new Error("Google Docs requires an OAuth2 access token. Connect Google or add credentials.");

    const headers = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
    const base = "https://docs.googleapis.com/v1/documents";

    const action = params.action || context.inputs?.action || "readDocument";

    switch (action) {
      case "readDocument": {
        if (!params.documentId) throw new Error("documentId is required");
        const res = await fetch(`${base}/${params.documentId}`, { headers });
        const json = await res.json();
        if (!res.ok) throw new Error(`Docs readDocument failed: ${json.error?.message || res.statusText}`);

        // Extract plain text from the document body
        const plainText = (json.body?.content || [])
          .map((block) =>
            (block.paragraph?.elements || [])
              .map((el) => el.textRun?.content || "")
              .join("")
          )
          .join("")
          .trim();

        return {
          documentId: json.documentId,
          title: json.title,
          text: plainText,
          document: json,
        };
      }

      case "createDocument": {
        if (!params.title) throw new Error("title is required");
        // Step 1: Create the document
        const res = await fetch(base, {
          method: "POST",
          headers,
          body: JSON.stringify({ title: params.title }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(`Docs createDocument failed: ${json.error?.message || res.statusText}`);

        const documentId = json.documentId;

        // Step 2: Insert content if provided
        if (params.content) {
          const batchRes = await fetch(`${base}/${documentId}:batchUpdate`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              requests: [
                {
                  insertText: {
                    location: { index: 1 },
                    text: params.content,
                  },
                },
              ],
            }),
          });
          if (!batchRes.ok) {
            const errJson = await batchRes.json().catch(() => ({}));
            throw new Error(`Docs insertText failed: ${errJson.error?.message || batchRes.statusText}`);
          }
        }

        return {
          documentId,
          title: params.title,
          url: `https://docs.google.com/document/d/${documentId}/edit`,
        };
      }

      case "appendText": {
        if (!params.documentId) throw new Error("documentId is required");
        if (!params.text) throw new Error("text is required");

        // Get current document end index
        const docRes = await fetch(`${base}/${params.documentId}`, { headers });
        const docJson = await docRes.json();
        if (!docRes.ok) throw new Error(`Docs fetch failed: ${docJson.error?.message || docRes.statusText}`);

        const content = docJson.body?.content || [];
        const lastBlock = content[content.length - 1];
        const endIndex = lastBlock?.endIndex ? lastBlock.endIndex - 1 : 1;

        const batchRes = await fetch(`${base}/${params.documentId}:batchUpdate`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            requests: [
              {
                insertText: {
                  location: { index: endIndex },
                  text: `\n${params.text}`,
                },
              },
            ],
          }),
        });
        const batchJson = await batchRes.json();
        if (!batchRes.ok) throw new Error(`Docs appendText failed: ${batchJson.error?.message || batchRes.statusText}`);

        return { success: true, documentId: params.documentId, appended: params.text.slice(0, 100) };
      }

      case "replaceText": {
        if (!params.documentId) throw new Error("documentId is required");
        if (!params.findText) throw new Error("findText is required");

        const batchRes = await fetch(`${base}/${params.documentId}:batchUpdate`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            requests: [
              {
                replaceAllText: {
                  containsText: { text: params.findText, matchCase: false },
                  replaceText: params.replaceText || "",
                },
              },
            ],
          }),
        });
        const batchJson = await batchRes.json();
        if (!batchRes.ok) throw new Error(`Docs replaceText failed: ${batchJson.error?.message || batchRes.statusText}`);

        const occurrences = batchJson.replies?.[0]?.replaceAllText?.occurrencesChanged || 0;
        return { success: true, documentId: params.documentId, occurrencesChanged: occurrences };
      }

      default:
        throw new Error(`Unknown Google Docs action: ${action}`);
    }
  },
};
