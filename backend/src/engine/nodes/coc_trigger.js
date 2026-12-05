export default {
  name: "coc_trigger",
  displayName: "CoC Trigger (Manual / Interval)",
  description: "Starts a Clash Automation workflow manually or on a periodic interval.",
  category: "Clash of Clans",
  sideEffectClass: "READ_ONLY",
  credentials: [],
  hasTarget: false,
  hasSource: true,
  outputs: ["out"],
  actions: [
    {
      name: "start",
      displayName: "Start Automation",
      fields: [
        {
          name: "mode",
          type: "select",
          options: ["manual", "interval"],
          default: "manual",
        },
        {
          name: "intervalSeconds",
          type: "string",
          default: "10",
          placeholder: "10",
        },
      ],
    },
  ],

  async execute(context, params) {
    return {
      triggered: true,
      mode: params.mode || "manual",
      intervalSeconds: Number(params.intervalSeconds || 10),
      timestamp: new Date().toISOString(),
      payload: context.payload || {},
    };
  },
};
