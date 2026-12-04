export default {
  name: "facebook",
  displayName: "Facebook",
  description: "Post to a Facebook Page",
  hasTarget: true,
  hasSource: true,
  credentials: [
    {
      name: "facebookApi",
      type: "apiKey",
      fields: [
        { name: "pageAccessToken", type: "password", required: true, placeholder: "Page Access Token" },
        { name: "pageId", type: "string", required: true, placeholder: "Facebook Page ID" },
      ],
    },
  ],
  actions: [
    {
      name: "post",
      displayName: "Create Page Post",
      fields: [
        {
          name: "message",
          type: "text",
          required: true,
          placeholder: "Hello Facebook! {{payload.text}}",
          description: "The content of your Facebook post.",
        },
        {
          name: "link",
          type: "string",
          required: false,
          placeholder: "https://example.com",
          description: "Optional URL to attach to the post.",
        },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const { message, link } = params;

    if (!message) throw new Error("Facebook Node: message is required to post");
    if (!credentials?.pageAccessToken) throw new Error("Facebook Node: Page Access Token is required");
    if (!credentials?.pageId) throw new Error("Facebook Node: Page ID is required");

    const { pageAccessToken, pageId } = credentials;

    const url = new URL(`https://graph.facebook.com/v19.0/${pageId}/feed`);
    url.searchParams.append("access_token", pageAccessToken);

    const body = { message };
    if (link && typeof link === "string" && link.trim().startsWith("http")) {
      body.link = link.trim();
    }

    const response = await fetch(url.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Facebook API error ${response.status}: ${errText}`);
    }

    const result = await response.json();

    return {
      success: true,
      postId: result.id || null,
      message: "Facebook post created successfully",
    };
  },
};
