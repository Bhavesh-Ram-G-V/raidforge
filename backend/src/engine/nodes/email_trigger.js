export default {
  name: "email_trigger",
  displayName: "Email Trigger",
  description: "Starts the workflow when a new email arrives in the configured mailbox",
  hasTarget: false,
  hasSource: true,
  credentials: [
    {
      name: "imap",
      type: "imap",
      fields: [
        { name: "host", type: "string", required: true, default: "imap.gmail.com" },
        { name: "port", type: "string", required: true, default: "993" },
        { name: "secure", type: "select", required: true, options: ["true", "false"], default: "true" },
        { name: "user", type: "string", required: true, placeholder: "your@email.com" },
        { name: "pass", type: "password", required: true, placeholder: "App password or IMAP password" },
      ],
    },
  ],
  actions: [
    {
      name: "onEmail",
      displayName: "On Email Received",
      fields: [
        {
          name: "mailbox",
          type: "string",
          required: false,
          default: "INBOX",
          placeholder: "INBOX",
          description: "Mailbox folder to monitor (e.g. INBOX).",
        },
        {
          name: "filterSubject",
          type: "string",
          required: false,
          placeholder: "vuln:",
          description: "Optional subject prefix/filter. Only trigger if subject matches.",
        },
        {
          name: "markSeen",
          type: "select",
          required: false,
          options: ["false", "true"],
          default: "true",
          description: "Mark emails as seen after reading.",
        },
      ],
    },
  ],

  async execute(context, params) {
    const { from, subject, textBody, htmlBody, date, messageId, to } = context.payload || {};
    const { filterSubject } = params;

    if (filterSubject) {
      const subjectLower = (subject || "").toLowerCase();
      const filterLower = filterSubject.toLowerCase();
      if (!subjectLower.includes(filterLower)) {
        return {
          skipped: true,
          reason: "Subject did not match filter",
          subject,
        };
      }
    }

    return {
      from: from || "",
      to: to || "",
      subject: subject || "",
      textBody: textBody || "",
      htmlBody: htmlBody || "",
      date: date || "",
      messageId: messageId || "",
      triggeredAt: new Date().toISOString(),
    };
  },
};
