export default {
  name: "whatsapp",
  displayName: "WhatsApp",
  description: "Send messages via WhatsApp Business Cloud API",
  hasTarget: true,
  hasSource: true,
  credentials: [
    {
      name: "whatsappApi",
      type: "apiKey",
      fields: [
        { name: "accessToken",   type: "password", required: true, placeholder: "System User Access Token from Meta Business" },
        { name: "phoneNumberId", type: "string",   required: true, placeholder: "Phone Number ID (from Meta Business → WhatsApp)" },
      ],
    },
  ],
  actions: [
    {
      name: "sendTextMessage",
      displayName: "Send Text Message",
      fields: [
        { name: "to",   type: "string", required: true,  placeholder: "91XXXXXXXXXX (country code + number, no +)" },
        { name: "text", type: "text",   required: true,  placeholder: "Hello! Your event is on {{payload.date}}" },
      ],
    },
    {
      name: "sendTemplateMessage",
      displayName: "Send Template Message",
      fields: [
        { name: "to",           type: "string", required: true,  placeholder: "91XXXXXXXXXX" },
        { name: "templateName", type: "string", required: true,  placeholder: "hello_world" },
        { name: "languageCode", type: "string", required: false, placeholder: "en_US", default: "en_US" },
        { name: "bodyParams",   type: "text",   required: false, placeholder: '["John", "July 25"]', description: "JSON array of parameter values for the template body" },
      ],
    },
    {
      name: "sendImageMessage",
      displayName: "Send Image",
      fields: [
        { name: "to",      type: "string", required: true,  placeholder: "91XXXXXXXXXX" },
        { name: "imageUrl", type: "string", required: true,  placeholder: "https://example.com/image.png" },
        { name: "caption", type: "string", required: false, placeholder: "Check this out!" },
      ],
    },
    {
      name: "sendDocumentMessage",
      displayName: "Send Document",
      fields: [
        { name: "to",          type: "string", required: true,  placeholder: "91XXXXXXXXXX" },
        { name: "documentUrl", type: "string", required: true,  placeholder: "https://example.com/report.pdf" },
        { name: "filename",    type: "string", required: false, placeholder: "report.pdf" },
        { name: "caption",     type: "string", required: false, placeholder: "Here is your report" },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const { accessToken, phoneNumberId } = credentials || {};
    if (!accessToken) throw new Error("WhatsApp requires an access token");
    if (!phoneNumberId) throw new Error("WhatsApp requires a phone number ID");

    const action = params.action || "sendTextMessage";
    const apiVersion = "v19.0";
    const url = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
    const headers = {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    };

    async function callWhatsApp(body) {
      const res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        const errMsg = json.error?.message || json.error?.error_data?.details || JSON.stringify(json);
        throw new Error(`WhatsApp API error ${res.status}: ${errMsg}`);
      }
      return { success: true, messageId: json.messages?.[0]?.id, response: json };
    }

    function formatPhoneNumber(numStr) {
      let clean = String(numStr || "").replace(/[^0-9]/g, "");
      if (clean.length === 10) {
        clean = "91" + clean; // Auto-prefix India country code 91 for 10-digit numbers
      }
      return clean;
    }

    if (action === "sendTextMessage" || action === "sendMessage") {
      const rawTo = params.to || params.phoneNumber;
      const text = params.text || params.message;
      if (!rawTo) throw new Error("WhatsApp sendTextMessage: 'to' phone number is required");
      if (!text) throw new Error("WhatsApp sendTextMessage: 'text' is required");
      const cleanTo = formatPhoneNumber(rawTo);
      return callWhatsApp({
        messaging_product: "whatsapp",
        to: cleanTo,
        type: "text",
        text: { body: text },
      });
    }

    if (action === "sendTemplateMessage") {
      const rawTo = params.to || params.phoneNumber;
      const { templateName, languageCode = "en_US", bodyParams } = params;
      if (!rawTo) throw new Error("WhatsApp sendTemplateMessage: 'to' is required");
      if (!templateName) throw new Error("WhatsApp sendTemplateMessage: 'templateName' is required");
      const cleanTo = formatPhoneNumber(rawTo);

      let components = [];
      if (bodyParams) {
        try {
          const paramArray = JSON.parse(bodyParams);
          if (Array.isArray(paramArray) && paramArray.length > 0) {
            components = [{
              type: "body",
              parameters: paramArray.map(v => ({ type: "text", text: String(v) })),
            }];
          }
        } catch {
          throw new Error("WhatsApp sendTemplateMessage: bodyParams must be a valid JSON array");
        }
      }

      return callWhatsApp({
        messaging_product: "whatsapp",
        to: cleanTo,
        type: "template",
        template: {
          name: templateName,
          language: { code: languageCode },
          ...(components.length > 0 ? { components } : {}),
        },
      });
    }

    if (action === "sendImageMessage") {
      const rawTo = params.to || params.phoneNumber;
      const { imageUrl, caption } = params;
      if (!rawTo) throw new Error("WhatsApp sendImageMessage: 'to' is required");
      if (!imageUrl) throw new Error("WhatsApp sendImageMessage: 'imageUrl' is required");
      const cleanTo = formatPhoneNumber(rawTo);
      const imagePayload = { link: imageUrl };
      if (caption) imagePayload.caption = caption;
      return callWhatsApp({
        messaging_product: "whatsapp",
        to: cleanTo,
        type: "image",
        image: imagePayload,
      });
    }

    if (action === "sendDocumentMessage") {
      const rawTo = params.to || params.phoneNumber;
      const { documentUrl, filename, caption } = params;
      if (!rawTo) throw new Error("WhatsApp sendDocumentMessage: 'to' is required");
      if (!documentUrl) throw new Error("WhatsApp sendDocumentMessage: 'documentUrl' is required");
      const cleanTo = formatPhoneNumber(rawTo);
      const docPayload = { link: documentUrl };
      if (filename) docPayload.filename = filename;
      if (caption) docPayload.caption = caption;
      return callWhatsApp({
        messaging_product: "whatsapp",
        to: cleanTo,
        type: "document",
        document: docPayload,
      });
    }

    throw new Error(`Unknown WhatsApp action: ${action}`);
  },
};
