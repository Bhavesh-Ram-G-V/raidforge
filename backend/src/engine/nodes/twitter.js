export default {
  name: "twitter",
  displayName: "Twitter / X",
  description: "Post tweets, reply, search, and send DMs on Twitter / X",
  hasTarget: true,
  hasSource: true,
  credentials: [
    {
      name: "twitterApi",
      type: "apiKey",
      fields: [
        { name: "apiKey",             type: "password", required: true,  placeholder: "API Key (Consumer Key)" },
        { name: "apiSecret",          type: "password", required: true,  placeholder: "API Key Secret (Consumer Secret)" },
        { name: "accessToken",        type: "password", required: true,  placeholder: "Access Token" },
        { name: "accessTokenSecret",  type: "password", required: true,  placeholder: "Access Token Secret" },
      ],
    },
  ],
  actions: [
    {
      name: "postTweet",
      displayName: "Post Tweet",
      fields: [
        { name: "text", type: "text", required: true, placeholder: "Hello Twitter! {{payload.text}}", description: "The text content of the tweet (max 280 chars)." },
        { name: "replyToId", type: "string", required: false, placeholder: "Tweet ID to reply to (optional)" },
      ],
    },
    {
      name: "searchTweets",
      displayName: "Search Recent Tweets",
      fields: [
        { name: "query",    type: "string", required: true,  placeholder: "#nodejs lang:en -is:retweet" },
        { name: "maxResults", type: "string", required: false, placeholder: "10", default: "10" },
      ],
    },
    {
      name: "getUserInfo",
      displayName: "Get User Info",
      fields: [
        { name: "username", type: "string", required: true, placeholder: "elonmusk" },
      ],
    },
    {
      name: "sendDM",
      displayName: "Send Direct Message",
      fields: [
        { name: "recipientId", type: "string", required: true,  placeholder: "Recipient's Twitter User ID" },
        { name: "text",        type: "text",   required: true,  placeholder: "Hello from FlowForge!" },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const { apiKey, apiSecret, accessToken, accessTokenSecret } = credentials || {};
    const cleanApiKey = (apiKey || "").trim();
    const cleanApiSecret = (apiSecret || "").trim();
    const cleanAccessToken = (accessToken || "").trim();
    const cleanAccessTokenSecret = (accessTokenSecret || "").trim();

    if (!cleanApiKey || !cleanApiSecret || !cleanAccessToken || !cleanAccessTokenSecret) {
      throw new Error("Twitter requires apiKey, apiSecret, accessToken, and accessTokenSecret");
    }

    // RFC 5849 strict percent-encoding for OAuth 1.0a
    const percentEncode = (str) =>
      encodeURIComponent(String(str)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

    // OAuth 1.0a signer
    const crypto = await import("crypto");
    function oauthSign(method, url, oauthParams, bodyParams = {}) {
      const allParams = { ...oauthParams, ...bodyParams };
      const sortedKeys = Object.keys(allParams).sort();
      const parameterString = sortedKeys.map(k =>
        `${percentEncode(k)}=${percentEncode(allParams[k])}`
      ).join("&");

      const baseString = `${method.toUpperCase()}&${percentEncode(url)}&${percentEncode(parameterString)}`;
      const signingKey = `${percentEncode(cleanApiSecret)}&${percentEncode(cleanAccessTokenSecret)}`;
      return crypto.default.createHmac("sha1", signingKey).update(baseString).digest("base64");
    }

    function buildAuthHeader(method, url, bodyParams = {}) {
      const nonce = crypto.default.randomBytes(16).toString("hex");
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const oauthParams = {
        oauth_consumer_key: cleanApiKey,
        oauth_nonce: nonce,
        oauth_signature_method: "HMAC-SHA1",
        oauth_timestamp: timestamp,
        oauth_token: cleanAccessToken,
        oauth_version: "1.0",
      };
      oauthParams.oauth_signature = oauthSign(method, url, oauthParams, bodyParams);
      const header = "OAuth " + Object.keys(oauthParams).sort().map(k =>
        `${percentEncode(k)}="${percentEncode(oauthParams[k])}"`
      ).join(", ");
      return header;
    }

    const action = params.action || "postTweet";

    if (action === "postTweet" || action === "createTweet") {
      const { text, replyToId } = params;
      if (!text) throw new Error("Twitter postTweet: text is required");

      const url = "https://api.twitter.com/2/tweets";
      const body = { text };
      if (replyToId) body.reply = { in_reply_to_tweet_id: replyToId };

      const authHeader = buildAuthHeader("POST", url);
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(`Twitter API error ${res.status}: ${JSON.stringify(json.errors || json.detail || json)}`);
      return { success: true, tweetId: json.data?.id, text: json.data?.text };
    }

    if (action === "searchTweets") {
      const { query, maxResults = "10" } = params;
      if (!query) throw new Error("Twitter searchTweets: query is required");

      const url = `https://api.twitter.com/2/tweets/search/recent?query=${encodeURIComponent(query)}&max_results=${maxResults}&tweet.fields=created_at,author_id,public_metrics`;
      const authHeader = buildAuthHeader("GET", `https://api.twitter.com/2/tweets/search/recent`);
      const res = await fetch(url, { headers: { Authorization: authHeader } });
      const json = await res.json();
      if (!res.ok) throw new Error(`Twitter search error ${res.status}: ${JSON.stringify(json.errors || json.detail || json)}`);
      return { tweets: json.data || [], meta: json.meta };
    }

    if (action === "getUserInfo") {
      const { username } = params;
      if (!username) throw new Error("Twitter getUserInfo: username is required");

      const url = `https://api.twitter.com/2/users/by/username/${username}?user.fields=description,public_metrics,profile_image_url,verified`;
      const authHeader = buildAuthHeader("GET", `https://api.twitter.com/2/users/by/username/${username}`);
      const res = await fetch(url, { headers: { Authorization: authHeader } });
      const json = await res.json();
      if (!res.ok) throw new Error(`Twitter getUserInfo error ${res.status}: ${JSON.stringify(json.errors || json.detail || json)}`);
      return { user: json.data };
    }

    if (action === "sendDM") {
      const { recipientId, text } = params;
      if (!recipientId || !text) throw new Error("Twitter sendDM: recipientId and text are required");

      const url = "https://api.twitter.com/2/dm_conversations/with/:participant_id/messages".replace(":participant_id", recipientId);
      const body = { text };
      const authHeader = buildAuthHeader("POST", url);
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: authHeader, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(`Twitter DM error ${res.status}: ${JSON.stringify(json.errors || json.detail || json)}`);
      return { success: true, dmConversationId: json.data?.dm_conversation_id };
    }

    throw new Error(`Unknown Twitter action: ${action}`);
  },
};
