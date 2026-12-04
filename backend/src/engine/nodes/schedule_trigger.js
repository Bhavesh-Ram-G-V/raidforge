export default {
  name: "schedule_trigger",
  displayName: "Schedule Trigger",
  description: "Triggers the workflow daily at a specific time",
  credentials: [],
  hasTarget: false,
  hasSource: true,
  actions: [
    {
      name: "schedule",
      displayName: "Run at Time",
      fields: [
        {
          name: "time",
          type: "string",
          required: true,
          placeholder: "09:00",
          description: "Time of day in HH:MM format (24-hour) to run the workflow (e.g. 14:30).",
        },
      ],
    },
  ],

  async execute(context, params) {
    // This node just provides the payload down the chain
    return {
      triggered: true,
      timestamp: new Date().toISOString(),
      payload: context.payload || {},
      scheduledTime: params.time,
    };
  },
};
