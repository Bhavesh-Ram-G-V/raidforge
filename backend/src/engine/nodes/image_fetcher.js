export default {
  name: "image_fetcher",
  displayName: "Image Fetcher",
  description:
    "Find or generate an image from a text description. Tries real photos first (Unsplash, Pexels), falls back to AI generation (Pollinations.ai). Output imageUrl can be piped to LinkedIn, Instagram, Facebook, etc.",
  hasTarget: true,
  hasSource: true,
  credentials: [],
  actions: [
    {
      name: "fetchImage",
      displayName: "Fetch / Generate Image",
      fields: [
        {
          name: "query",
          type: "text",
          required: true,
          placeholder: "technology innovation futuristic, {{outputs.nodeId.topic}}",
          description:
            "Describe the image you want. Supports {{expressions}} from upstream nodes.",
        },
        {
          name: "source",
          type: "select",
          required: false,
          options: ["auto", "unsplash", "pexels", "generate"],
          default: "auto",
          description:
            "auto = try real photos first, then generate. unsplash/pexels = real photos only. generate = AI-generated image (Pollinations.ai, free).",
        },
        {
          name: "unsplashApiKey",
          type: "password",
          required: false,
          placeholder: "Unsplash API Access Key (free at unsplash.com/developers)",
          description: "Optional. Enables Unsplash photo search.",
        },
        {
          name: "pexelsApiKey",
          type: "password",
          required: false,
          placeholder: "Pexels API key (free at pexels.com/api)",
          description: "Optional. Enables Pexels photo search.",
        },
        {
          name: "width",
          type: "string",
          required: false,
          default: "1280",
          placeholder: "1280",
          description: "Image width in pixels (for generated images).",
        },
        {
          name: "height",
          type: "string",
          required: false,
          default: "720",
          placeholder: "720",
          description: "Image height in pixels (for generated images).",
        },
        {
          name: "style",
          type: "string",
          required: false,
          placeholder: "photorealistic, minimalist, vibrant",
          description: "Optional style hint appended to the query for generated images.",
        },
      ],
    },
  ],

  async execute(context, params) {
    const {
      query: rawQuery,
      source = "auto",
      unsplashApiKey,
      pexelsApiKey,
      width = "1280",
      height = "720",
      style,
    } = params;

    if (!rawQuery) throw new Error("Image Fetcher: query is required");

    // Clean the query — strip newlines/extra whitespace
    const query = rawQuery.replace(/\s+/g, " ").trim().slice(0, 200);
    const styledQuery = style ? `${query} ${style}` : query;

    const tryUnsplash = async () => {
      if (!unsplashApiKey) return null;
      try {
        const encoded = encodeURIComponent(query.slice(0, 100));
        const res = await fetch(`https://api.unsplash.com/search/photos?query=${encoded}&per_page=1&orientation=landscape`, {
          headers: { Authorization: `Client-ID ${unsplashApiKey}` },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return null;
        const data = await res.json();
        const photo = data?.results?.[0];
        if (!photo) return null;
        return { imageUrl: photo.urls.regular, source: "unsplash", query, unsplashId: photo.id };
      } catch {
        return null;
      }
    };

    const tryPexels = async () => {
      if (!pexelsApiKey) return null;
      try {
        const encoded = encodeURIComponent(query.slice(0, 100));
        const res = await fetch(
          `https://api.pexels.com/v1/search?query=${encoded}&per_page=1&orientation=landscape`,
          {
            headers: { Authorization: pexelsApiKey },
            signal: AbortSignal.timeout(8000),
          }
        );
        if (!res.ok) return null;
        const data = await res.json();
        const photo = data?.photos?.[0];
        if (!photo) return null;
        const imgUrl = photo.src?.large2x || photo.src?.large || photo.src?.original;
        return { imageUrl: imgUrl, source: "pexels", query, pexelsId: photo.id, photographer: photo.photographer };
      } catch {
        return null;
      }
    };

    const generatePollinationsImage = () => {
      const w = parseInt(width) || 1280;
      const h = parseInt(height) || 720;
      // Add prefix to strictly force it to generate the subject and avoid fallback flowers
      const safeQuery = "A beautiful high quality photograph of: " + styledQuery;
      const encoded = encodeURIComponent(safeQuery.slice(0, 500));
      const seed = Math.floor(Math.random() * 999999);
      const imageUrl = `https://image.pollinations.ai/prompt/${encoded}?width=${w}&height=${h}&seed=${seed}&nologo=true`;
      return { imageUrl, source: "pollinations", query: styledQuery };
    };

    if (source === "unsplash") {
      const result = await tryUnsplash();
      if (result) return result;
      throw new Error("Image Fetcher: Unsplash returned no image for this query");
    }

    if (source === "pexels") {
      if (!pexelsApiKey) throw new Error("Image Fetcher: Pexels API key is required when source=pexels");
      const result = await tryPexels();
      if (result) return result;
      throw new Error("Image Fetcher: Pexels returned no image for this query");
    }

    if (source === "generate") {
      return generatePollinationsImage();
    }

    // auto: try real photos first, fall back to generation
    const pexelsResult = await tryPexels();
    if (pexelsResult) return pexelsResult;

    const unsplashResult = await tryUnsplash();
    if (unsplashResult) return unsplashResult;

    // Fallback: AI generation (always works, free)
    return generatePollinationsImage();
  },
};
