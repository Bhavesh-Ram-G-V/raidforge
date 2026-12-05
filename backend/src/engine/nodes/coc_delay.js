export default {
  name: "coc_delay",
  displayName: "Wait (Durable Timer)",
  description: "Suspends the run until resume_at in PostgreSQL without blocking the worker.",
  category: "Clash of Clans",
  sideEffectClass: "READ_ONLY",
  credentials: [],
  hasTarget: true,
  hasSource: true,
  outputs: ["out"],
  actions: [
    {
      name: "wait",
      displayName: "Schedule Durable Delay",
      fields: [
        {
          name: "milliseconds",
          type: "string",
          default: "5000",
          placeholder: "5000",
        },
      ],
    },
  ],

  async execute(context, params) {
    const delayMs = Math.min(300000, Math.max(500, Number(params.milliseconds || 5000)));
    const resumeAt = new Date(Date.now() + delayMs).toISOString();
    return {
      __control: "WAIT_TIMER",
      delayMs,
      resumeAt,
    };
  },
};
