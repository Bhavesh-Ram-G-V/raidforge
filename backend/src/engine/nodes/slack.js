export default {
  name: "slack",
  displayName: "Slack",
  description: "Send messages to Slack channels",
  credentials: [
    {
      name: "slackApi",
      type: "oauth2",
      fields: [
        { name: "accessToken", type: "password", required: true, placeholder: "xoxb-..." },
      ],
    },
  ],
  actions: [
    {
      name: "sendMessage",
      displayName: "Send Message",
      fields: [
        { name: "channel", type: "string", required: true, placeholder: "#general" },
        { name: "text", type: "text", required: true, placeholder: "Hello from workflow!" },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const { channel, text } = params;
    if (!channel || !text) throw new Error("Slack requires channel and text");
    if (!credentials?.accessToken) throw new Error("Slack requires an access token");

    const response = await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ channel, text }),
    });

    const result = await response.json();
    if (!result.ok) throw new Error(`Slack API error: ${result.error}`);
    return result;
  },
};
