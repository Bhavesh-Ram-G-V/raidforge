export default {
  name: "telegram",
  displayName: "Telegram",
  description: "Send messages or documents via Telegram Bot",
  credentials: [
    {
      name: "telegramBot",
      type: "apiKey",
      fields: [
        { name: "botToken", type: "password", required: true, placeholder: "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11" },
      ],
    },
  ],
  actions: [
    {
      name: "sendMessage",
      displayName: "Send Message",
      fields: [
        { name: "chatId", type: "string", required: true, placeholder: "-1001234567890" },
        { name: "text", type: "text", required: false, placeholder: "Hello from workflow!" },
        { name: "parseMode", type: "select", required: false, options: ["Markdown", "HTML", "None"], default: "Markdown" },
      ],
    },
    {
      name: "sendDocument",
      displayName: "Send Document (PDF)",
      fields: [
        { name: "chatId", type: "string", required: true, placeholder: "-1001234567890" },
        { name: "documentField", type: "string", required: true, placeholder: "{{outputs.vuln_scanner.pdfBase64}}", description: "Expression pointing to base64 PDF data from a previous node" },
        { name: "filename", type: "string", required: false, placeholder: "report.pdf" },
        { name: "caption", type: "text", required: false, placeholder: "Here is your scan report!" },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const botToken = (credentials?.botToken || "").trim();
    if (!botToken) throw new Error("Telegram requires a bot token");

    const action = params.action || "sendMessage";

    async function callTelegram(method, body, isForm = false) {
      const url = `https://api.telegram.org/bot${botToken}/${method}`;
      let response;
      try {
        response = await fetch(url, isForm
          ? { method: "POST", body, headers: body.getHeaders() }
          : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
        );
      } catch (err) {
        throw new Error(`Telegram network error: ${err.message}`);
      }
      const rawText = await response.text();
      if (!rawText) throw new Error("Telegram returned an empty response");
      const result = JSON.parse(rawText);
      if (!result.ok) throw new Error(`Telegram API error: ${result.description}`);
      return result;
    }

    if (action === "sendDocument") {
      const { chatId, documentField, filename = "report.pdf", caption = "" } = params;
      if (!chatId) throw new Error("Telegram sendDocument requires a chat ID");

      let pdfBase64 = documentField;
      if (documentField && documentField.startsWith("{{")) {
        pdfBase64 = documentField;
      }
      if (!pdfBase64) throw new Error("No PDF data found. Check the documentField expression.");

      const binaryData = Buffer.from(pdfBase64, "base64");
      const FormData = (await import("form-data")).default;
      const form = new FormData();
      form.append("chat_id", chatId);
      form.append("document", binaryData, { filename, contentType: "application/pdf" });
      if (caption) form.append("caption", caption);

      return callTelegram("sendDocument", form, true);
    }

    // Default: sendMessage
    const { chatId, text, parseMode = "Markdown" } = params;
    if (!chatId) throw new Error("Telegram requires a chat ID");

    const body = { chat_id: chatId, text: text || "" };
    if (parseMode !== "None") body.parse_mode = parseMode;

    return callTelegram("sendMessage", body);
  },
};
