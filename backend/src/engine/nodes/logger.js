export default {
  name: "logger",
  displayName: "Debug Logger",
  description: "Logs data to the server console and execution results",
  credentials: [],
  hasTarget: true,
  hasSource: false,
  actions: [
    {
      name: "log",
      displayName: "Log Data",
      fields: [],
    },
  ],

  async execute(context) {
    console.log("[Logger]", JSON.stringify(context.inputs, null, 2));
    return { logged: true, input: context.inputs };
  },
};
