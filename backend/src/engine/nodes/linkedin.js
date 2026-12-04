// ─── LinkedIn text cleanup ────────────────────────────────────────────────────

/**
 * Strip Markdown formatting from text so it reads naturally on LinkedIn.
 * Returns { cleanText, mentions } where mentions = [{ raw, name, start, length }]
 */
function parseLinkedInText(raw) {
  // Collect @mention positions BEFORE any stripping (positions will shift after strip)
  const mentionPattern = /@([\w][\w\s&.'-]{1,60}?)(?=[^a-zA-Z0-9]|$)/g;
  const rawMentions = [];
  let m;
  while ((m = mentionPattern.exec(raw)) !== null) {
    rawMentions.push({ raw: m[0], name: m[1].trim(), rawStart: m.index, rawLength: m[0].length });
  }

  let text = raw;

  // ## Heading / # Heading → HEADING (uppercase emphasis, LinkedIn-style)
  text = text.replace(/^#{1,6}\s+(.+)$/gm, (_, heading) => heading.toUpperCase());

  // **bold** or __bold__ → plain text
  text = text.replace(/(\*\*|__)(.*?)\1/gs, "$2");

  // *italic* or _italic_ → plain text
  text = text.replace(/(\*|_)(.*?)\1/g, "$2");

  // ~~strikethrough~~ → plain text
  text = text.replace(/~~(.*?)~~/g, "$1");

  // Inline code `code` → plain text
  text = text.replace(/`([^`]+)`/g, "$1");

  // Code blocks ```...``` → plain text
  text = text.replace(/```[\s\S]*?```/g, "");

  // Markdown links [text](url) → text (url)
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)");

  // Collapse 3+ blank lines → 2 blank lines max
  text = text.replace(/\n{3,}/g, "\n\n");

  // Trim leading/trailing whitespace
  text = text.trim();

  // Now calculate updated positions for mentions in the cleaned text
  // (We search for the mention names in the cleaned text since position shifts happen)
  const mentions = [];
  for (const mention of rawMentions) {
    const searchName = mention.raw; // @Name
    const idx = text.indexOf(searchName);
    if (idx !== -1) {
      mentions.push({
        name: mention.name,
        raw: mention.raw,
        start: idx,
        length: mention.raw.length,
      });
    }
  }

  return { cleanText: text, mentions };
}

/**
 * Try to find a LinkedIn Organization URN by company name using the LinkedIn People Search API.
 * Returns urn string or null if not found / API not available.
 */
async function resolveCompanyUrn(companyName, accessToken) {
  try {
    // Search for organization by vanity name heuristic (lowercased, no spaces)
    const vanity = companyName.toLowerCase().replace(/[^a-z0-9]/g, "");
    const res = await fetch(
      `https://api.linkedin.com/v2/organizations?q=vanityName&vanityName=${encodeURIComponent(vanity)}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "X-Restli-Protocol-Version": "2.0.0",
        },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const org = data?.elements?.[0];
    if (org?.id) return `urn:li:organization:${org.id}`;
  } catch {
    // Fallback: try localizedName search
  }

  try {
    // Alternate: organization search by name keyword
    const res2 = await fetch(
      `https://api.linkedin.com/v2/organizationalEntityAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "X-Restli-Protocol-Version": "2.0.0",
        },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res2.ok) return null;
    const data2 = await res2.json();
    // Find any admin org whose name matches
    for (const element of data2?.elements || []) {
      const orgUrn = element.organizationalTarget;
      if (orgUrn) {
        const orgId = orgUrn.split(":").pop();
        const orgRes = await fetch(`https://api.linkedin.com/v2/organizations/${orgId}?fields=id,localizedName`, {
          headers: { Authorization: `Bearer ${accessToken}`, "X-Restli-Protocol-Version": "2.0.0" },
          signal: AbortSignal.timeout(4000),
        });
        if (orgRes.ok) {
          const org = await orgRes.json();
          if (org.localizedName?.toLowerCase().includes(companyName.toLowerCase())) {
            return `urn:li:organization:${org.id}`;
          }
        }
      }
    }
  } catch { /* ignore */ }

  return null;
}

/**
 * Build LinkedIn shareAnnotations from resolved mentions.
 * annotations = [{ entity: { company: urn }, textRange: { start, length } }]
 */
async function buildMentionAnnotations(mentions, accessToken) {
  const annotations = [];
  for (const mention of mentions) {
    const urn = await resolveCompanyUrn(mention.name, accessToken);
    if (urn) {
      annotations.push({
        entity: { company: urn },
        textRange: { start: mention.start, length: mention.length },
      });
    }
    // Person mentions require special partner-level API access; skip for now.
  }
  return annotations;
}

// ─── LinkedIn Node ────────────────────────────────────────────────────────────

export default {
  name: "linkedin",
  displayName: "LinkedIn",
  description: "Post to LinkedIn (profile or page) with optional image. Strips Markdown and auto-tags @companies.",
  hasTarget: true,
  hasSource: true,
  credentials: [
    {
      name: "linkedinApi",
      type: "apiKey",
      fields: [
        { name: "accessToken", type: "password", required: true, placeholder: "LinkedIn Access Token" },
        {
          name: "authorUrn",
          type: "string",
          required: true,
          placeholder: "urn:li:person:YOUR_ID or urn:li:organization:YOUR_PAGE_ID",
        },
        {
          name: "personUrn",
          type: "string",
          required: false,
          placeholder: "urn:li:person:YOUR_ID (alias for authorUrn)",
        },
      ],
    },
  ],
  actions: [
    {
      name: "post",
      displayName: "Create Post",
      fields: [
        {
          name: "text",
          type: "text",
          required: true,
          placeholder: "Hello LinkedIn! {{payload.text}}",
          description:
            "Post content. Markdown (**bold**, ## headings) is automatically stripped. Use @CompanyName to tag organizations.",
        },
        {
          name: "visibility",
          type: "select",
          required: true,
          options: ["PUBLIC", "CONNECTIONS"],
          default: "PUBLIC",
          description: "Who can see this post.",
        },
        {
          name: "imageUrl",
          type: "string",
          required: false,
          placeholder: "https://… or {{outputs.image_fetcher_node.imageUrl}}",
          description: "Optional image URL. Pipe from Image Fetcher node using {{outputs.nodeId.imageUrl}}.",
        },
      ],
    },
  ],

  async execute(context, params, credentials) {
    let { text, visibility = "PUBLIC", imageUrl } = params;

    if (!text) throw new Error("LinkedIn Node: text is required to post");
    if (!credentials?.accessToken) throw new Error("LinkedIn Node: Access Token is required");

    const author = credentials?.authorUrn || credentials?.personUrn;
    if (!author) throw new Error("LinkedIn Node: Author URN is required (person or organization)");

    const accessToken = credentials.accessToken;

    // ── 1. Strip Markdown, extract @mentions ────────────────────────────────
    const { cleanText, mentions } = parseLinkedInText(text);

    // ── 2. Resolve @mentions to LinkedIn URNs (best-effort) ─────────────────
    const annotations = mentions.length > 0
      ? await buildMentionAnnotations(mentions, accessToken)
      : [];

    // ── 3. Upload image if provided ─────────────────────────────────────────
    let mediaUrn = null;
    if (imageUrl) {
      try {
        // Step 3a: Register upload
        const registerResp = await fetch("https://api.linkedin.com/v2/assets?action=registerUpload", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Restli-Protocol-Version": "2.0.0",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            registerUploadRequest: {
              recipes: ["urn:li:digitalmediaRecipe:feedshare-image"],
              owner: author,
              serviceRelationships: [
                { relationshipType: "OWNER", identifier: "urn:li:userGeneratedContent" },
              ],
            },
          }),
        });

        if (!registerResp.ok) {
          const err = await registerResp.text();
          console.warn(`LinkedIn image register failed (continuing without image): ${err}`);
          mediaUrn = null;
        } else {
          const registerData = await registerResp.json();
          const uploadUrl =
            registerData.value.uploadMechanism[
              "com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"
            ].uploadUrl;
          const mediaAsset = registerData.value.asset;

          // Step 3b: Upload image bytes
          const imgResp = await fetch(imageUrl, { signal: AbortSignal.timeout(30000) });
          if (!imgResp.ok) throw new Error("Failed to fetch image from URL");
          const imgBuffer = await imgResp.arrayBuffer();

          // Detect content type from response
          const contentType = imgResp.headers.get("content-type") || "image/jpeg";

          const uploadResp = await fetch(uploadUrl, {
            method: "POST",
            headers: { "Content-Type": contentType },
            body: imgBuffer,
          });

          if (uploadResp.ok || uploadResp.status === 201) {
            mediaUrn = mediaAsset;
          } else {
            const err = await uploadResp.text();
            console.warn(`LinkedIn image upload failed (continuing without image): ${err}`);
          }
        }
      } catch (imgErr) {
        console.warn(`LinkedIn image error (continuing without image): ${imgErr.message}`);
        mediaUrn = null;
      }
    }

    // ── 4. Build post body ──────────────────────────────────────────────────
    const shareContent = {
      shareCommentary: {
        text: cleanText,
        ...(annotations.length > 0 && { annotations }),
      },
      shareMediaCategory: mediaUrn ? "IMAGE" : "NONE",
      ...(mediaUrn && {
        media: [
          {
            status: "READY",
            media: mediaUrn,
          },
        ],
      }),
    };

    const body = {
      author,
      lifecycleState: "PUBLISHED",
      specificContent: {
        "com.linkedin.ugc.ShareContent": shareContent,
      },
      visibility: {
        "com.linkedin.ugc.MemberNetworkVisibility": visibility,
      },
    };

    // ── 5. Post to LinkedIn ─────────────────────────────────────────────────
    const response = await fetch("https://api.linkedin.com/v2/ugcPosts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`LinkedIn API error ${response.status}: ${errText}`);
    }

    const result = await response.json();

    return {
      success: true,
      postId: result.id || null,
      message: "Post created successfully",
      cleanText,
      mentionsResolved: annotations.length,
      hasImage: !!mediaUrn,
    };
  },
};
