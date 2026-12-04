export default {
  name: "instagram",
  displayName: "Instagram",
  description: "Post to an Instagram Professional Account",
  hasTarget: true,
  hasSource: true,
  credentials: [
    {
      name: "instagramApi",
      type: "apiKey",
      fields: [
        { name: "accessToken", type: "password", required: true, placeholder: "Facebook/Instagram Access Token" },
        { name: "igUserId", type: "string", required: true, placeholder: "Instagram User ID" },
      ],
    },
  ],
  actions: [
    {
      name: "post",
      displayName: "Create Image Post",
      fields: [
        {
          name: "imageUrl",
          type: "string",
          required: true,
          placeholder: "https://example.com/image.jpg",
          description: "Publicly accessible URL of the image to post.",
        },
        {
          name: "caption",
          type: "text",
          required: false,
          placeholder: "Hello Instagram! #awesome",
          description: "The caption for your Instagram post.",
        },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const { imageUrl, caption } = params;

    if (!imageUrl) throw new Error("Instagram Node: imageUrl is required to post");
    if (!credentials?.accessToken) throw new Error("Instagram Node: Access Token is required");
    if (!credentials?.igUserId) throw new Error("Instagram Node: Instagram User ID is required");

    const { accessToken, igUserId } = credentials;

    // Step 1: Create media container
    const createUrl = new URL(`https://graph.facebook.com/v19.0/${igUserId}/media`);
    createUrl.searchParams.append("access_token", accessToken);
    createUrl.searchParams.append("image_url", imageUrl);
    if (caption) createUrl.searchParams.append("caption", caption);

    const createResp = await fetch(createUrl.toString(), { method: "POST" });
    const createResText = await createResp.text();

    if (!createResp.ok) {
      let detail = createResText;
      try {
        const json = JSON.parse(createResText);
        if (json.error?.message) detail = json.error.message;
      } catch {}

      if (detail.includes("permission") || detail.includes("instagram_content_publish")) {
        throw new Error(
          `Instagram Error: Missing 'instagram_content_publish' permission. Please reconnect your Facebook account in the Credentials tab.`
        );
      }
      if (detail.includes("image_url") || detail.includes("URL") || detail.includes("download")) {
        throw new Error(
          `Instagram Error: Image URL must be a publicly accessible direct link to a JPEG/PNG image (e.g. https://.../image.jpg). Localhost or private URLs will fail. Meta response: ${detail}`
        );
      }
      throw new Error(`Instagram API Media Create failed (${createResp.status}): ${detail}`);
    }

    let createData;
    try { createData = JSON.parse(createResText); } catch {
      throw new Error(`Instagram API returned non-JSON response on media create: ${createResText}`);
    }

    const creationId = createData.id;
    if (!creationId) {
      throw new Error("Instagram API returned success but no media creation ID was found.");
    }

    // Step 1.5: Poll container status until FINISHED (up to 10 attempts / ~15s)
    let isReady = false;
    for (let attempt = 1; attempt <= 10; attempt++) {
      const statusUrl = `https://graph.facebook.com/v19.0/${creationId}?fields=status_code,status&access_token=${accessToken}`;
      try {
        const statusResp = await fetch(statusUrl);
        if (statusResp.ok) {
          const statusData = await statusResp.json();
          if (statusData.status_code === "FINISHED") {
            isReady = true;
            break;
          }
          if (statusData.status_code === "ERROR") {
            throw new Error(`Instagram container processing failed: ${statusData.status || "Unknown error"}`);
          }
        }
      } catch (e) {
        if (e.message.includes("container processing failed")) throw e;
      }
      // Wait 1.5 seconds between status checks
      await new Promise((r) => setTimeout(r, 1500));
    }

    // Step 2: Publish media container
    const publishUrl = new URL(`https://graph.facebook.com/v19.0/${igUserId}/media_publish`);
    publishUrl.searchParams.append("access_token", accessToken);
    publishUrl.searchParams.append("creation_id", creationId);

    const publishResp = await fetch(publishUrl.toString(), { method: "POST" });
    const publishResText = await publishResp.text();

    if (!publishResp.ok) {
      let detail = publishResText;
      try {
        const json = JSON.parse(publishResText);
        if (json.error?.message) detail = json.error.message;
      } catch {}

      throw new Error(`Instagram API Media Publish failed (${publishResp.status}): ${detail}`);
    }

    let publishData;
    try { publishData = JSON.parse(publishResText); } catch {
      publishData = {};
    }

    return {
      success: true,
      postId: publishData.id || creationId,
      message: "Instagram post created successfully",
    };
  },
};
