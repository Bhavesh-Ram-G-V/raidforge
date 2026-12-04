/**
 * Telegram Bot Trigger
 *
 * This node is a "trigger" — it has no incoming connections.
 * It receives messages from Telegram groups/chats via the webhook at:
 *   POST /webhook/telegram/:workflowId
 *
 * Setup:
 *   1. Add this node to your workflow and save.
 *   2. Note the Webhook URL shown in the node (e.g. http://your-server:3001/webhook/telegram/<workflowId>)
 *   3. Register it with Telegram:
 *      curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=<WEBHOOK_URL>"
 *   4. Post a URL in your Telegram group — the workflow runs automatically.
 *
 * Trigger payload injected into workflow context:
 *   payload.text      — the message text (the URL your team posts)
 *   payload.chatId    — the chat/group ID (for sending the report back)
 *   payload.messageId — the original message ID
 *   payload.from      — sender info
 */

export default {
  name: "telegram_trigger",
  displayName: "Telegram Bot Trigger",
  description: "Starts the workflow when a message is posted in a Telegram chat/group",
  hasTarget: false,
  hasSource: true,
  credentials: [
    {
      name: "telegramBot",
      type: "apiKey",
      fields: [
        {
          name: "botToken",
          type: "password",
          required: true,
          placeholder: "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11",
        },
      ],
    },
  ],
  actions: [
    {
      name: "onMessage",
      displayName: "On Message Received",
      fields: [
        {
          name: "webhookPath",
          type: "string",
          required: false,
          placeholder: "Auto-generated from workflow ID",
          description:
            "Webhook path is automatically set to /webhook/telegram/{workflowId}. This field is read-only.",
        },
        {
          name: "filterPattern",
          type: "string",
          required: false,
          placeholder: "https?://.*",
          description:
            "Optional regex. Only trigger if the message matches this pattern (e.g. URL only). Leave empty to trigger on all messages.",
        },
      ],
    },
  ],

  /**
   * execute() is called by the runner when a Telegram webhook fires.
   * The triggerPayload (from the webhook) is passed in via context.payload.
   * This node simply passes the payload through for downstream nodes.
   */
  async execute(context, params) {
    const { text, chatId, messageId, from } = context.payload || {};
    const { filterPattern } = params;

    if (filterPattern) {
      try {
        const regex = new RegExp(filterPattern);
        if (!regex.test(text || "")) {
          return {
            skipped: true,
            reason: "Message did not match filterPattern",
            text,
          };
        }
      } catch {
        // Invalid regex — skip filter
      }
    }

    return {
      text: text || "",
      chatId: chatId || "",
      messageId: messageId || null,
      from: from || {},
      triggeredAt: new Date().toISOString(),
    };
  },
};
