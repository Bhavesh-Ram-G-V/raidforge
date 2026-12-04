export default {
  name: "trigger",
  displayName: "Webhook Trigger",
  description: "Starts a workflow when a webhook is received",
  credentials: [],
  hasTarget: false,
  hasSource: true,
  actions: [
    {
      name: "respond",
      displayName: "Respond to Webhook",
      fields: [],
    },
  ],

  async execute(context) {
    return { triggered: true, timestamp: new Date().toISOString(), payload: context.payload || {} };
  },
};
