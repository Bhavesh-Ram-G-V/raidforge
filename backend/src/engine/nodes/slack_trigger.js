export default {
  name: "slack_trigger",
  displayName: "Slack Bot Trigger",
  description: "Starts the workflow when a message is posted in a Slack channel",
  hasTarget: false,
  hasSource: true,
  credentials: [
    {
      name: "slackApi",
      type: "oauth2",
      fields: [
        { name: "accessToken", type: "password", required: true, placeholder: "xoxb-..." },
        { name: "signingSecret", type: "password", required: false, placeholder: "Your Slack signing secret" },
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
          description: "Webhook path is automatically set to /webhook/slack/{workflowId}.",
        },
        {
          name: "filterPattern",
          type: "string",
          required: false,
          placeholder: "https?://.*",
          description: "Optional regex. Only trigger if the message matches this pattern.",
        },
        {
          name: "channels",
          type: "string",
          required: false,
          placeholder: "#general,#random",
          description: "Comma-separated channel names to listen to. Leave empty for all.",
        },
      ],
    },
  ],

  async execute(context, params) {
    const { text, channel, channelId, user, userId, eventTs } = context.payload || {};
    const { filterPattern, channels } = params;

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

    if (channels) {
      const allowed = channels.split(",").map((c) => c.trim().toLowerCase());
      if (channel && !allowed.includes(channel.toLowerCase())) {
        return {
          skipped: true,
          reason: "Channel not in allowed list",
          text,
          channel,
        };
      }
    }

    return {
      text: text || "",
      channel: channel || "",
      channelId: channelId || "",
      user: user || "",
      userId: userId || "",
      eventTs: eventTs || null,
      triggeredAt: new Date().toISOString(),
    };
  },
};
