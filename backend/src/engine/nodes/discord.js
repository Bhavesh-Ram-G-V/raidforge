export default {
  name: "discord",
  displayName: "Discord",
  description: "Send messages and embeds to Discord channels via Webhook or Bot",
  hasTarget: true,
  hasSource: true,
  credentials: [
    {
      name: "discordApi",
      type: "apiKey",
      fields: [
        { name: "webhookUrl", type: "password", required: false, placeholder: "https://discord.com/api/webhooks/... (easiest method)" },
        { name: "botToken",   type: "password", required: false, placeholder: "Bot Token (if using Bot API instead of webhook)" },
      ],
    },
  ],
  actions: [
    {
      name: "sendMessage",
      displayName: "Send Message",
      fields: [
        { name: "content",   type: "text",   required: true,  placeholder: "Hello from FlowForge! 🚀" },
        { name: "username",  type: "string", required: false, placeholder: "FlowForge Bot (optional display name for webhook)" },
        { name: "channelId", type: "string", required: false, placeholder: "Channel ID (only needed when using Bot Token, not webhook)" },
      ],
    },
    {
      name: "sendEmbed",
      displayName: "Send Rich Embed",
      fields: [
        { name: "title",       type: "string", required: true,  placeholder: "Workflow Alert" },
        { name: "description", type: "text",   required: false, placeholder: "Your workflow completed successfully." },
        { name: "color",       type: "string", required: false, placeholder: "5865F2", default: "5865F2", description: "Hex color without # (default is Discord blurple)" },
        { name: "url",         type: "string", required: false, placeholder: "https://example.com (optional link on title)" },
        { name: "footerText",  type: "string", required: false, placeholder: "Sent by FlowForge" },
        { name: "username",    type: "string", required: false, placeholder: "FlowForge Bot" },
        { name: "channelId",   type: "string", required: false, placeholder: "Channel ID (only for Bot Token)" },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const { webhookUrl, botToken } = credentials || {};
    if (!webhookUrl && !botToken) {
      throw new Error("Discord requires either a Webhook URL or a Bot Token in credentials");
    }

    const action = params.action || "sendMessage";

    // ── Webhook mode (no auth header needed) ──
    async function postViaWebhook(body) {
      if (!webhookUrl) throw new Error("Discord: Webhook URL not configured. Add it in credentials.");
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      // Discord returns 204 No Content on success for webhooks
      if (res.status === 204) return { success: true };
      const text = await res.text();
      let json;
      try { json = JSON.parse(text); } catch { json = { raw: text }; }
      if (!res.ok) throw new Error(`Discord Webhook error ${res.status}: ${JSON.stringify(json)}`);
      return { success: true, message: json };
    }

    // ── Bot Token mode ──
    async function postViaBot(channelId, body) {
      if (!botToken) throw new Error("Discord: Bot Token not configured. Add it in credentials.");
      if (!channelId) throw new Error("Discord: channelId is required when using a Bot Token");
      const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bot ${botToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(`Discord Bot API error ${res.status}: ${JSON.stringify(json)}`);
      return { success: true, messageId: json.id };
    }

    if (action === "sendMessage") {
      const { content, username, channelId } = params;
      if (!content) throw new Error("Discord sendMessage: content is required");

      const body = { content };
      if (username) body.username = username;

      if (webhookUrl) return postViaWebhook(body);
      return postViaBot(channelId, body);
    }

    if (action === "sendEmbed") {
      const { title, description, color = "5865F2", url, footerText, username, channelId } = params;
      if (!title) throw new Error("Discord sendEmbed: title is required");

      const embed = {
        title,
        color: parseInt(color.replace("#", ""), 16) || 0x5865F2,
      };
      if (description) embed.description = description;
      if (url) embed.url = url;
      if (footerText) embed.footer = { text: footerText };
      embed.timestamp = new Date().toISOString();

      const body = { embeds: [embed] };
      if (username) body.username = username;

      if (webhookUrl) return postViaWebhook(body);
      return postViaBot(channelId, body);
    }

    throw new Error(`Unknown Discord action: ${action}`);
  },
};
