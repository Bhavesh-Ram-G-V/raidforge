export default {
  name: "youtube",
  displayName: "YouTube",
  description: "Search videos, get channel stats, manage comments, playlists, and video details",
  credentials: [
    {
      name: "googleOAuth",
      type: "oauth2",
      fields: [
        { name: "accessToken", type: "password", required: true, placeholder: "Google OAuth2 access token" },
      ],
    },
  ],
  actions: [
    {
      name: "searchVideos",
      displayName: "Search Videos",
      fields: [
        { name: "query", type: "string", required: true, placeholder: "e.g. AI automation tutorials" },
        { name: "maxResults", type: "string", required: false, default: "10", placeholder: "10" },
        { name: "order", type: "string", required: false, default: "relevance", placeholder: "relevance | date | viewCount | rating" },
        { name: "type", type: "string", required: false, default: "video", placeholder: "video | channel | playlist" },
      ],
    },
    {
      name: "getChannelStats",
      displayName: "Get Channel Stats",
      fields: [
        { name: "channelId", type: "string", required: false, placeholder: "Channel ID (leave empty for your own channel)" },
        { name: "handle", type: "string", required: false, placeholder: "e.g. @mkbhd (optional)" },
      ],
    },
    {
      name: "getVideoDetails",
      displayName: "Get Video Details",
      fields: [
        { name: "videoId", type: "string", required: true, placeholder: "e.g. dQw4w9WgXcQ" },
      ],
    },
    {
      name: "postComment",
      displayName: "Post Comment on Video",
      fields: [
        { name: "videoId", type: "string", required: true, placeholder: "Video ID to comment on" },
        { name: "text", type: "text", required: true, placeholder: "Comment text..." },
      ],
    },
    {
      name: "replyToComment",
      displayName: "Reply to Comment",
      fields: [
        { name: "parentId", type: "string", required: true, placeholder: "Top-level comment ID" },
        { name: "text", type: "text", required: true, placeholder: "Reply text..." },
      ],
    },
    {
      name: "listPlaylistItems",
      displayName: "List Playlist Items",
      fields: [
        { name: "playlistId", type: "string", required: true, placeholder: "Playlist ID" },
        { name: "maxResults", type: "string", required: false, default: "10", placeholder: "10" },
      ],
    },
    {
      name: "addVideoToPlaylist",
      displayName: "Add Video to Playlist",
      fields: [
        { name: "playlistId", type: "string", required: true, placeholder: "Playlist ID" },
        { name: "videoId", type: "string", required: true, placeholder: "Video ID to insert" },
      ],
    },
    {
      name: "updateVideoDetails",
      displayName: "Update Video Metadata",
      fields: [
        { name: "videoId", type: "string", required: true, placeholder: "Video ID" },
        { name: "title", type: "string", required: true, placeholder: "New video title" },
        { name: "description", type: "text", required: false, placeholder: "New video description" },
        { name: "tags", type: "string", required: false, placeholder: "tag1, tag2, tag3" },
        { name: "categoryId", type: "string", required: false, default: "28", placeholder: "28 (Science & Tech)" },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const token = credentials?.accessToken;
    if (!token) throw new Error("YouTube requires a valid Google OAuth2 access token");

    const headers = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
    const base = "https://www.googleapis.com/youtube/v3";
    const action = params.action || context.inputs?.action || "searchVideos";

    switch (action) {
      case "searchVideos": {
        const q = encodeURIComponent(params.query || "");
        const maxResults = params.maxResults || "10";
        const order = params.order || "relevance";
        const type = params.type || "video";
        const url = `${base}/search?part=snippet&q=${q}&maxResults=${maxResults}&order=${order}&type=${type}`;

        const res = await fetch(url, { headers });
        const json = await res.json();
        if (!res.ok) throw new Error(`YouTube search failed: ${json.error?.message || res.statusText}`);

        const results = (json.items || []).map((item) => ({
          id: item.id?.videoId || item.id?.channelId || item.id?.playlistId,
          kind: item.id?.kind,
          title: item.snippet?.title,
          description: item.snippet?.description,
          channelTitle: item.snippet?.channelTitle,
          publishedAt: item.snippet?.publishedAt,
          thumbnail: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.default?.url,
          url: item.id?.videoId ? `https://www.youtube.com/watch?v=${item.id.videoId}` : null,
        }));

        return { count: results.length, query: params.query, videos: results };
      }

      case "getChannelStats": {
        let url;
        if (params.channelId) {
          url = `${base}/channels?part=snippet,statistics,contentDetails&id=${encodeURIComponent(params.channelId)}`;
        } else if (params.handle) {
          const cleanHandle = params.handle.replace(/^@/, "");
          url = `${base}/channels?part=snippet,statistics,contentDetails&forHandle=${encodeURIComponent(cleanHandle)}`;
        } else {
          url = `${base}/channels?part=snippet,statistics,contentDetails&mine=true`;
        }

        const res = await fetch(url, { headers });
        const json = await res.json();
        if (!res.ok) throw new Error(`YouTube getChannelStats failed: ${json.error?.message || res.statusText}`);

        const channel = json.items?.[0];
        if (!channel) throw new Error("No YouTube channel found matching the given parameters");

        return {
          id: channel.id,
          title: channel.snippet?.title,
          description: channel.snippet?.description,
          customUrl: channel.snippet?.customUrl,
          publishedAt: channel.snippet?.publishedAt,
          subscriberCount: channel.statistics?.subscriberCount,
          viewCount: channel.statistics?.viewCount,
          videoCount: channel.statistics?.videoCount,
          hiddenSubscriberCount: channel.statistics?.hiddenSubscriberCount,
          uploadsPlaylistId: channel.contentDetails?.relatedPlaylists?.uploads,
        };
      }

      case "getVideoDetails": {
        if (!params.videoId) throw new Error("videoId is required");
        const url = `${base}/videos?part=snippet,statistics,contentDetails&id=${encodeURIComponent(params.videoId)}`;

        const res = await fetch(url, { headers });
        const json = await res.json();
        if (!res.ok) throw new Error(`YouTube getVideoDetails failed: ${json.error?.message || res.statusText}`);

        const video = json.items?.[0];
        if (!video) throw new Error(`Video not found: ${params.videoId}`);

        return {
          id: video.id,
          title: video.snippet?.title,
          description: video.snippet?.description,
          channelTitle: video.snippet?.channelTitle,
          channelId: video.snippet?.channelId,
          tags: video.snippet?.tags || [],
          viewCount: video.statistics?.viewCount,
          likeCount: video.statistics?.likeCount,
          commentCount: video.statistics?.commentCount,
          duration: video.contentDetails?.duration,
          publishedAt: video.snippet?.publishedAt,
          url: `https://www.youtube.com/watch?v=${video.id}`,
        };
      }

      case "postComment": {
        if (!params.videoId) throw new Error("videoId is required");
        if (!params.text) throw new Error("Comment text is required");

        const url = `${base}/commentThreads?part=snippet`;
        const body = {
          snippet: {
            videoId: params.videoId,
            topLevelComment: {
              snippet: {
                textOriginal: params.text,
              },
            },
          },
        };

        const res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(`YouTube postComment failed: ${json.error?.message || res.statusText}`);

        return {
          success: true,
          commentId: json.id,
          authorName: json.snippet?.topLevelComment?.snippet?.authorDisplayName,
          text: json.snippet?.topLevelComment?.snippet?.textOriginal,
          publishedAt: json.snippet?.topLevelComment?.snippet?.publishedAt,
        };
      }

      case "replyToComment": {
        if (!params.parentId) throw new Error("parentId is required");
        if (!params.text) throw new Error("Reply text is required");

        const url = `${base}/comments?part=snippet`;
        const body = {
          snippet: {
            parentId: params.parentId,
            textOriginal: params.text,
          },
        };

        const res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(`YouTube replyToComment failed: ${json.error?.message || res.statusText}`);

        return {
          success: true,
          commentId: json.id,
          parentId: params.parentId,
          text: json.snippet?.textOriginal,
        };
      }

      case "listPlaylistItems": {
        if (!params.playlistId) throw new Error("playlistId is required");
        const maxResults = params.maxResults || "10";
        const url = `${base}/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(params.playlistId)}&maxResults=${maxResults}`;

        const res = await fetch(url, { headers });
        const json = await res.json();
        if (!res.ok) throw new Error(`YouTube listPlaylistItems failed: ${json.error?.message || res.statusText}`);

        const items = (json.items || []).map((item) => ({
          itemId: item.id,
          videoId: item.contentDetails?.videoId || item.snippet?.resourceId?.videoId,
          title: item.snippet?.title,
          description: item.snippet?.description,
          position: item.snippet?.position,
          videoUrl: `https://www.youtube.com/watch?v=${item.snippet?.resourceId?.videoId}`,
        }));

        return { count: items.length, playlistId: params.playlistId, items };
      }

      case "addVideoToPlaylist": {
        if (!params.playlistId) throw new Error("playlistId is required");
        if (!params.videoId) throw new Error("videoId is required");

        const url = `${base}/playlistItems?part=snippet`;
        const body = {
          snippet: {
            playlistId: params.playlistId,
            resourceId: {
              kind: "youtube#video",
              videoId: params.videoId,
            },
          },
        };

        const res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(`YouTube addVideoToPlaylist failed: ${json.error?.message || res.statusText}`);

        return {
          success: true,
          itemId: json.id,
          playlistId: params.playlistId,
          videoId: params.videoId,
          title: json.snippet?.title,
        };
      }

      case "updateVideoDetails": {
        if (!params.videoId) throw new Error("videoId is required");
        if (!params.title) throw new Error("Title is required");

        const tagsList = params.tags ? params.tags.split(",").map((t) => t.trim()).filter(Boolean) : [];
        const url = `${base}/videos?part=snippet`;

        const body = {
          id: params.videoId,
          snippet: {
            title: params.title,
            description: params.description || "",
            categoryId: params.categoryId || "28",
            tags: tagsList,
          },
        };

        const res = await fetch(url, {
          method: "PUT",
          headers,
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(`YouTube updateVideoDetails failed: ${json.error?.message || res.statusText}`);

        return {
          success: true,
          videoId: json.id,
          title: json.snippet?.title,
          description: json.snippet?.description,
          tags: json.snippet?.tags,
        };
      }

      default:
        throw new Error(`Unknown YouTube action: ${action}`);
    }
  },
};
