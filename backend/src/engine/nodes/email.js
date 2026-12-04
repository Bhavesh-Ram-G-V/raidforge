import nodemailer from "nodemailer";

export default {
  name: "email",
  displayName: "Email",
  description: "Send an email via SMTP",
  credentials: [
    {
      name: "smtp",
      type: "smtp",
      fields: [
        { name: "host", type: "string", required: true, default: "smtp.gmail.com" },
        { name: "port", type: "string", required: true, default: "587" },
        { name: "secure", type: "select", required: true, options: ["false", "true"], default: "false" },
        { name: "user", type: "string", required: true, placeholder: "your@email.com" },
        { name: "pass", type: "password", required: true, placeholder: "App password" },
      ],
    },
  ],
  actions: [
    {
      name: "send",
      displayName: "Send Email",
      fields: [
        { name: "to", type: "string", required: true, placeholder: "recipient@email.com" },
        { name: "subject", type: "string", required: false, default: "Workflow Notification" },
        { name: "body", type: "text", required: false, placeholder: "Message body" },
        { name: "attachmentBase64", type: "text", required: false, placeholder: "Base64 encoded file content (e.g. {{outputs.nodeId.pdfBase64}})", description: "Optional base64-encoded attachment" },
        { name: "attachmentFilename", type: "string", required: false, placeholder: "report.pdf", description: "Filename for the attachment" },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const { to, subject, body, attachmentBase64, attachmentFilename } = params;
    if (!to) throw new Error("Email requires a recipient");
    if (!credentials) throw new Error("Email requires SMTP credentials");

    const transport = nodemailer.createTransport({
      host: credentials.host || "smtp.gmail.com",
      port: parseInt(credentials.port || "587"),
      secure: credentials.secure === "true",
      family: 4,
      auth: { user: credentials.user, pass: credentials.pass },
    });

    const mailOptions = {
      from: credentials.user,
      to,
      subject: subject || "Workflow Notification",
      html: body || "",
    };

    if (attachmentBase64) {
      mailOptions.attachments = [
        {
          filename: attachmentFilename || "attachment.bin",
          content: attachmentBase64,
          encoding: "base64",
        },
      ];
    }

    const info = await transport.sendMail(mailOptions);

    return { messageId: info.messageId, accepted: info.accepted, rejected: info.rejected };
  },
};
