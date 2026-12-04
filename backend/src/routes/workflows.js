import { Router } from "express";
import { query } from "../db/index.js";
import { enqueueExecution } from "../queue/index.js";
import { optionalAuth } from "../middleware/auth.js";

const router = Router();

// Attach user info if JWT present (non-blocking)
router.use(optionalAuth);

// Helper: resolve tenant_id for the current request.
// Falls back to the super admin sentinel tenant so legacy code still works.
function getTenantId(req) {
  return req.user?.tenantId || "00000000-0000-0000-0000-000000000001";
}

// ─── Built-in Templates ────────────────────────────────────────────────────────

const TEMPLATES = [
  {
    id: "tpl_youtube_search",
    name: "YouTube Video Search",
    description: "Trigger → Searches for a YouTube video based on a query.",
    graph: {
      nodes: [
        {
          id: "node_yt_1",
          type: "trigger",
          position: { x: 100, y: 150 },
          data: { nodeName: "trigger", displayName: "Manual Trigger", hasTarget: false, hasSource: true, params: {} },
        },
        {
          id: "node_yt_2",
          type: "youtube",
          position: { x: 450, y: 150 },
          data: {
            nodeName: "youtube",
            displayName: "YouTube Search",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "searchVideos",
              query: "technology",
              maxResults: "5"
            },
          },
        },
      ],
      edges: [{ id: "e_yt_1_2", source: "node_yt_1", target: "node_yt_2" }],
    },
  },
  {
    id: "tpl_discord_webhook",
    name: "Discord Webhook Notification",
    description: "Webhook Trigger → Sends a message to a Discord channel.",
    graph: {
      nodes: [
        {
          id: "node_discord_1",
          type: "webhook",
          position: { x: 100, y: 150 },
          data: { nodeName: "webhook", displayName: "Webhook Trigger", hasTarget: false, hasSource: true, params: { path: "discord-notify", method: "POST" } },
        },
        {
          id: "node_discord_2",
          type: "discord",
          position: { x: 450, y: 150 },
          data: {
            nodeName: "discord",
            displayName: "Discord Message",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "sendMessage",
              content: "Hello from FlowForge! A new webhook was received."
            },
          },
        },
      ],
      edges: [{ id: "e_discord_1_2", source: "node_discord_1", target: "node_discord_2" }],
    },
  },
  {
    id: "tpl_whatsapp_message",
    name: "WhatsApp Message Sender",
    description: "Trigger → Sends a WhatsApp message.",
    graph: {
      nodes: [
        {
          id: "node_wa_1",
          type: "trigger",
          position: { x: 100, y: 150 },
          data: { nodeName: "trigger", displayName: "Manual Trigger", hasTarget: false, hasSource: true, params: {} },
        },
        {
          id: "node_wa_2",
          type: "whatsapp",
          position: { x: 450, y: 150 },
          data: {
            nodeName: "whatsapp",
            displayName: "WhatsApp Message",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "sendMessage",
              phoneNumber: "+1234567890",
              message: "Hello from FlowForge!"
            },
          },
        },
      ],
      edges: [{ id: "e_wa_1_2", source: "node_wa_1", target: "node_wa_2" }],
    },
  },
  {
    id: "tpl_twitter_post",
    name: "Twitter Auto-Poster",
    description: "Trigger → Publishes a tweet to X (Twitter).",
    graph: {
      nodes: [
        {
          id: "node_tw_1",
          type: "trigger",
          position: { x: 100, y: 150 },
          data: { nodeName: "trigger", displayName: "Manual Trigger", hasTarget: false, hasSource: true, params: {} },
        },
        {
          id: "node_tw_2",
          type: "twitter",
          position: { x: 450, y: 150 },
          data: {
            nodeName: "twitter",
            displayName: "Create Tweet",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "createTweet",
              text: "Hello world! This tweet was automated."
            },
          },
        },
      ],
      edges: [{ id: "e_tw_1_2", source: "node_tw_1", target: "node_tw_2" }],
    },
  },
  {
    id: "tpl_facebook_instagram",
    name: "Social Media Auto-Publisher (Facebook & Instagram)",
    description: "Trigger a post → automatically publishes to your Facebook Page and Instagram Professional account simultaneously.",
    graph: {
      nodes: [
        {
          id: "node_fb_ig_1",
          type: "trigger",
          position: { x: 100, y: 200 },
          data: {
            nodeName: "trigger",
            displayName: "Manual Trigger",
            hasTarget: false,
            hasSource: true,
            params: {},
          },
        },
        {
          id: "node_fb_ig_2",
          type: "facebook",
          position: { x: 450, y: 100 },
          data: {
            nodeName: "facebook",
            displayName: "Facebook Page Post",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "post",
              message: "{{payload.text || '🚀 Exciting announcement! Check out our latest update.'}}",
              link: "",
            },
          },
        },
        {
          id: "node_fb_ig_3",
          type: "instagram",
          position: { x: 450, y: 300 },
          data: {
            nodeName: "instagram",
            displayName: "Instagram Image Post",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "post",
              imageUrl: "{{payload.imageUrl || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1000&q=80'}}",
              caption: "{{payload.text || '🚀 Exciting announcement! Check out our latest update.'}}",
            },
          },
        },
      ],
      edges: [
        { id: "e_fb_ig_1_2", source: "node_fb_ig_1", target: "node_fb_ig_2" },
        { id: "e_fb_ig_1_3", source: "node_fb_ig_1", target: "node_fb_ig_3" },
      ],
    },
  },
  {
    id: "tpl_vuln_scanner",
    name: "Telegram → Vuln Scanner → Report",
    description:
      "Team posts a URL in Telegram → Scanner scans for XSS/SQLi → PDF report is sent back to the group.",
    graph: {
      nodes: [
        {
          id: "node_tpl_1",
          type: "telegram_trigger",
          position: { x: 100, y: 150 },
          data: {
            nodeName: "telegram_trigger",
            displayName: "Telegram Bot Trigger",
            hasTarget: false,
            hasSource: true,
            params: {
              filterPattern: "https?://",
            },
          },
        },
        {
          id: "node_tpl_2",
          type: "vuln_scanner",
          position: { x: 400, y: 150 },
          data: {
            nodeName: "vuln_scanner",
            displayName: "Vuln Scanner",
            hasTarget: true,
            hasSource: true,
            params: {
              scannerUrl: "http://scanner:5000/scan",
              targetUrl: "{{payload.text}}",
              requestMethod: "POST",
              requestBodyField: "url",
              timeoutSeconds: "120",
            },
          },
        },
        {
          id: "node_tpl_3",
          type: "telegram",
          position: { x: 700, y: 150 },
          data: {
            nodeName: "telegram",
            displayName: "Telegram",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "sendDocument",
              chatId: "{{payload.chatId}}",
              documentField: "{{outputs.node_tpl_2.pdfBase64}}",
              filename: "vuln_report.pdf",
              caption: "✅ Scan complete for {{payload.text}}",
            },
          },
        },
      ],
      edges: [
        { id: "e_tpl_1_2", source: "node_tpl_1", target: "node_tpl_2" },
        { id: "e_tpl_2_3", source: "node_tpl_2", target: "node_tpl_3" },
      ],
    },
  },
  {
    id: "tpl_email_vuln",
    name: "Email → Vuln Scanner → Email Reply",
    description: "Send an email with 'vuln: <url>' in the subject → Scanner scans for XSS/SQLi → PDF report is emailed back to you.",
    graph: {
      nodes: [
        {
          id: "node_tpl_e1",
          type: "email_trigger",
          position: { x: 100, y: 150 },
          data: {
            nodeName: "email_trigger",
            displayName: "Email Trigger",
            hasTarget: false,
            hasSource: true,
            params: {
              filterSubject: "vuln:",
              mailbox: "INBOX",
              markSeen: "false",
            },
          },
        },
        {
          id: "node_tpl_e2",
          type: "vuln_scanner",
          position: { x: 450, y: 150 },
          data: {
            nodeName: "vuln_scanner",
            displayName: "Vuln Scanner",
            hasTarget: true,
            hasSource: true,
            params: {
              scannerUrl: "http://scanner:5000/scan",
              targetUrl: "{{payload.textBody}}",
              requestMethod: "POST",
              requestBodyField: "url",
              timeoutSeconds: "120",
            },
          },
        },
        {
          id: "node_tpl_e3",
          type: "email",
          position: { x: 800, y: 150 },
          data: {
            nodeName: "email",
            displayName: "Email",
            hasTarget: true,
            hasSource: true,
            params: {
              to: "{{payload.from}}",
              subject: "✅ Vuln Report for {{payload.subject}}",
              body: "Scan complete for the URL in your email.\n\nVulnerability report attached.\n\n---\nFlowForge Automation",
              attachmentBase64: "{{outputs.node_tpl_e2.pdfBase64}}",
              attachmentFilename: "vuln_report.pdf",
            },
          },
        },
      ],
      edges: [
        { id: "e_tpl_e1_e2", source: "node_tpl_e1", target: "node_tpl_e2" },
        { id: "e_tpl_e2_e3", source: "node_tpl_e2", target: "node_tpl_e3" },
      ],
    },
  },
  {
    id: "tpl_http_notify",
    name: "HTTP Request → Telegram Notify",
    description: "Call an external API and send the response as a Telegram message.",
    graph: {
      nodes: [
        {
          id: "node_tpl_h1",
          type: "trigger",
          position: { x: 100, y: 150 },
          data: {
            nodeName: "trigger",
            displayName: "Manual Trigger",
            hasTarget: false,
            hasSource: true,
            params: {},
          },
        },
        {
          id: "node_tpl_h2",
          type: "http",
          position: { x: 400, y: 150 },
          data: {
            nodeName: "http",
            displayName: "HTTP Request",
            hasTarget: true,
            hasSource: true,
            params: {
              method: "GET",
              url: "https://api.example.com/data",
            },
          },
        },
        {
          id: "node_tpl_h3",
          type: "telegram",
          position: { x: 700, y: 150 },
          data: {
            nodeName: "telegram",
            displayName: "Telegram",
            hasTarget: true,
            hasSource: true,
            params: {
              chatId: "-1001234567890",
              text: "API Response: {{outputs.node_tpl_h2.data}}",
            },
          },
        },
      ],
      edges: [
        { id: "e_tpl_h1_h2", source: "node_tpl_h1", target: "node_tpl_h2" },
        { id: "e_tpl_h2_h3", source: "node_tpl_h2", target: "node_tpl_h3" },
      ],
    },
  },
  {
    id: "tpl_news_linkedin",
    name: "Daily AI News → LinkedIn",
    description: "Fetches top tech news from HackerNews, AI summarizes the top story, posts a professional LinkedIn post.",
    graph: {
      nodes: [
        {
          id: "node_fetch_news",
          type: "http",
          position: { x: 100, y: 150 },
          data: {
            nodeName: "http",
            displayName: "Fetch Top HN Stories",
            hasTarget: false,
            hasSource: true,
            params: {
              method: "GET",
              url: "https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=5&numericFilters=num_comments%3E10",
              headers: "{}",
            },
          },
        },
        {
          id: "node_ai_summarize",
          type: "ai",
          position: { x: 400, y: 150 },
          data: {
            nodeName: "ai",
            displayName: "AI Summarize → LinkedIn Post",
            hasTarget: true,
            hasSource: true,
            params: {
              model: "gemini-2.5-flash",
              systemPrompt: "You are a professional LinkedIn content writer. Create a concise, engaging LinkedIn post from the given news. Output ONLY the post text, no extra commentary.",
              prompt: "Here are the top tech stories from HackerNews today (JSON). Pick the MOST interesting one and write a concise professional LinkedIn post (2-3 sentences). Include the headline, key insight/takeaway, and end with 2-3 relevant hashtags. Stories: {{outputs.node_fetch_news.data}}",
              temperature: "0.3",
              maxTokens: "300",
              outputField: "postText",
            },
          },
        },
        {
          id: "node_linkedin_post",
          type: "linkedin",
          position: { x: 700, y: 150 },
          data: {
            nodeName: "linkedin",
            displayName: "Post to LinkedIn",
            hasTarget: true,
            hasSource: true,
            params: {
              text: "{{outputs.node_ai_summarize.postText}}",
              visibility: "PUBLIC",
            },
          },
        },
      ],
      edges: [
        { id: "e1", source: "node_fetch_news", target: "node_ai_summarize" },
        { id: "e2", source: "node_ai_summarize", target: "node_linkedin_post" },
      ],
    },
  },
  {
    id: "tpl_multi_social",
    name: "Daily Multi-Platform News",
    description: "Fetches tech news, uses AI to write tailored captions and an image prompt, then posts to LinkedIn, Facebook, and Instagram.",
    graph: {
      nodes: [
        {
          id: "node_fetch_news",
          type: "http",
          position: { x: 100, y: 300 },
          data: {
            nodeName: "http",
            displayName: "Fetch Tech News",
            hasTarget: false,
            hasSource: true,
            params: {
              method: "GET",
              url: "https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=5&numericFilters=num_comments%3E10",
              headers: "{}",
            },
          },
        },
        {
          id: "node_ai_summarize",
          type: "ai",
          position: { x: 400, y: 300 },
          data: {
            nodeName: "ai",
            displayName: "AI Post Generator",
            hasTarget: true,
            hasSource: true,
            params: {
              model: "google/gemma-4-31b-it:free",
              systemPrompt: "You are an expert social media manager. Output ONLY valid JSON with exactly these keys: 'linkedin' (professional summary), 'facebook' (engaging tone), 'instagram' (casual with emojis/hashtags), and 'imagePrompt' (a visual description of the news topic).",
              prompt: "Read these stories and generate the social media posts as JSON. Stories: {{outputs.node_fetch_news.data}}",
              temperature: "0.5",
              maxTokens: "800",
              outputField: "socialPosts",
            },
          },
        },
        {
          id: "node_linkedin",
          type: "linkedin",
          position: { x: 800, y: 100 },
          data: {
            nodeName: "linkedin",
            displayName: "LinkedIn Post",
            hasTarget: true,
            hasSource: true,
            params: {
              text: "{{outputs.node_ai_summarize.socialPosts.linkedin}}",
              visibility: "PUBLIC",
            },
          },
        },
        {
          id: "node_facebook",
          type: "facebook",
          position: { x: 800, y: 300 },
          data: {
            nodeName: "facebook",
            displayName: "Facebook Post",
            hasTarget: true,
            hasSource: true,
            params: {
              message: "{{outputs.node_ai_summarize.socialPosts.facebook}}",
            },
          },
        },
        {
          id: "node_instagram",
          type: "instagram",
          position: { x: 800, y: 500 },
          data: {
            nodeName: "instagram",
            displayName: "Instagram Post",
            hasTarget: true,
            hasSource: true,
            params: {
              imageUrl: "https://image.pollinations.ai/prompt/{{outputs.node_ai_summarize.socialPosts.imagePrompt}}",
              caption: "{{outputs.node_ai_summarize.socialPosts.instagram}}",
            },
          },
        },
      ],
      edges: [
        { id: "e1", source: "node_fetch_news", target: "node_ai_summarize" },
        { id: "e2", source: "node_ai_summarize", target: "node_linkedin" },
        { id: "e3", source: "node_ai_summarize", target: "node_facebook" },
        { id: "e4", source: "node_ai_summarize", target: "node_instagram" },
      ],
    },
  },
  {
    id: "tpl_team_onboarding",
    name: "Team Onboarding → Drive Docs → Sheets Log → Calendar Reminder",
    description:
      "When a new team member is added to a Google Sheet, create their onboarding doc in Drive, log the start date, and schedule a 30-day check-in on Calendar.",
    graph: {
      nodes: [
        {
          id: "node_onboard_1",
          type: "trigger",
          position: { x: 100, y: 200 },
          data: {
            nodeName: "trigger",
            displayName: "Manual Trigger",
            hasTarget: false,
            hasSource: true,
            params: {},
          },
        },
        {
          id: "node_onboard_2",
          type: "google_sheets",
          position: { x: 400, y: 200 },
          data: {
            nodeName: "google_sheets",
            displayName: "Sheets: Read New Hires",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "readRows",
              spreadsheetId: "YOUR_SPREADSHEET_ID",
              range: "NewHires!A2:D100",
            },
          },
        },
        {
          id: "node_onboard_3",
          type: "google_drive",
          position: { x: 700, y: 50 },
          data: {
            nodeName: "google_drive",
            displayName: "Drive: Create Onboarding Doc",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "createFile",
              name: "Onboarding_{{outputs.node_onboard_2.values.0.0}}__{{outputs.node_onboard_2.values.0.1}}",
              mimeType: "text/plain",
              content: "Welcome to the team {{outputs.node_onboard_2.values.0.1}}!\n\nRole: {{outputs.node_onboard_2.values.0.2}}\nStart Date: {{outputs.node_onboard_2.values.0.3}}\n\n--- Onboarding Checklist ---\n1. Set up email\n2. Add to Slack channels\n3. Intro meetings\n4. Assign mentor",
              parentFolder: "",
            },
          },
        },
        {
          id: "node_onboard_4",
          type: "google_calendar",
          position: { x: 700, y: 350 },
          data: {
            nodeName: "google_calendar",
            displayName: "Calendar: 30-Day Check-in",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "createEvent",
              calendarId: "primary",
              summary: "30-Day Check-in: {{outputs.node_onboard_2.values.0.1}}",
              description: "Check-in with {{outputs.node_onboard_2.values.0.1}} ({{outputs.node_onboard_2.values.0.2}}) who started on {{outputs.node_onboard_2.values.0.3}}",
              startDateTime: "{{$today}}T10:00:00",
              endDateTime: "{{$today}}T11:00:00",
              timeZone: "America/New_York",
              attendees: "{{outputs.node_onboard_2.values.0.0}}",
            },
          },
        },
      ],
      edges: [
        { id: "e_o1_o2", source: "node_onboard_1", target: "node_onboard_2" },
        { id: "e_o2_o3", source: "node_onboard_2", target: "node_onboard_3" },
        { id: "e_o2_o4", source: "node_onboard_2", target: "node_onboard_4" },
      ],
    },
  },
  {
    id: "tpl_weekly_report",
    name: "Weekly Report: Calendar Events → Sheets Summary",
    description:
      "Pulls this week's calendar events, summarizes them, and appends a weekly report row to a Google Sheet for team standup tracking.",
    graph: {
      nodes: [
        {
          id: "node_weekly_1",
          type: "trigger",
          position: { x: 100, y: 200 },
          data: {
            nodeName: "trigger",
            displayName: "Manual Trigger",
            hasTarget: false,
            hasSource: true,
            params: {},
          },
        },
        {
          id: "node_weekly_2",
          type: "google_calendar",
          position: { x: 400, y: 200 },
          data: {
            nodeName: "google_calendar",
            displayName: "Calendar: This Week's Events",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "listEvents",
              calendarId: "primary",
              maxResults: "50",
              timeMin: "{{$today}}T00:00:00Z",
              timeMax: "",
              query: "",
            },
          },
        },
        {
          id: "node_weekly_3",
          type: "google_sheets",
          position: { x: 700, y: 200 },
          data: {
            nodeName: "google_sheets",
            displayName: "Sheets: Log Weekly Report",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "appendRows",
              spreadsheetId: "YOUR_SPREADSHEET_ID",
              range: "Sheet1!A:D",
              values: '[["{{$today}}","{{outputs.node_weekly_2.events.length}} events this week","Report generated by FlowForge",""]]',
            },
          },
        },
      ],
      edges: [
        { id: "e_w1_w2", source: "node_weekly_1", target: "node_weekly_2" },
        { id: "e_w2_w3", source: "node_weekly_2", target: "node_weekly_3" },
      ],
    },
  },
  {
    id: "tpl_invoice_tracker",
    name: "Invoice Tracker: Drive PDF → Sheets Log",
    description:
      "Searches Google Drive for new invoice PDFs, reads metadata, and logs them into a Google Sheet tracker.",
    graph: {
      nodes: [
        {
          id: "node_inv_1",
          type: "trigger",
          position: { x: 100, y: 200 },
          data: {
            nodeName: "trigger",
            displayName: "Manual Trigger",
            hasTarget: false,
            hasSource: true,
            params: {},
          },
        },
        {
          id: "node_inv_2",
          type: "google_drive",
          position: { x: 400, y: 200 },
          data: {
            nodeName: "google_drive",
            displayName: "Drive: Find Invoice PDFs",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "listFiles",
              query: "mimeType='application/pdf'",
              pageSize: "20",
            },
          },
        },
        {
          id: "node_inv_3",
          type: "google_sheets",
          position: { x: 700, y: 200 },
          data: {
            nodeName: "google_sheets",
            displayName: "Sheets: Log Invoices",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "appendRows",
              spreadsheetId: "YOUR_SPREADSHEET_ID",
              range: "Sheet1!A:D",
              values: '[["{{outputs.node_inv_2.files.0.name}}","{{outputs.node_inv_2.files.0.id}}","{{outputs.node_inv_2.files.0.createdTime}}","{{outputs.node_inv_2.files.0.webViewLink}}"]]',
            },
          },
        },
      ],
      edges: [
        { id: "e_i1_i2", source: "node_inv_1", target: "node_inv_2" },
        { id: "e_i2_i3", source: "node_inv_2", target: "node_inv_3" },
      ],
    },
  },
  {
    id: "tpl_news_linkedin_image",
    name: "AI News → Image → LinkedIn (with Photo)",
    description:
      "Fetches top tech news, uses AI to write a LinkedIn post mentioning companies, finds a relevant photo, then posts to LinkedIn with the image.",
    graph: {
      nodes: [
        {
          id: "node_fetch_news",
          type: "http",
          position: { x: 50, y: 200 },
          data: {
            nodeName: "http",
            displayName: "Fetch Top HN Stories",
            hasTarget: false,
            hasSource: true,
            params: {
              method: "GET",
              url: "https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=5&numericFilters=num_comments%3E10",
              headers: "{}",
            },
          },
        },
        {
          id: "node_ai",
          type: "ai",
          position: { x: 320, y: 200 },
          data: {
            nodeName: "ai",
            displayName: "AI: Write LinkedIn Post",
            hasTarget: true,
            hasSource: true,
            params: {
              model: "google/gemma-4-31b-it:free",
              systemPrompt:
                "You are a professional LinkedIn content writer. Your response must contain ONLY the final LinkedIn post — no thinking, no reasoning, no preamble, no explanation, no 'I cannot determine', no 'Given that'. Start directly with the post text. Mention relevant company names with @ (e.g. @OpenAI, @Google, @Microsoft). The very last line must start with 'IMAGE:' followed by a 5-word image description.",
              prompt:
                "Here are today's top HackerNews stories as JSON. Each story has a 'title', 'url', 'points', and 'author' field.\n\nStories JSON:\n{{outputs.node_fetch_news.data}}\n\nPick the single most interesting story. Write a short, punchy LinkedIn post about it. Mention relevant companies. End with 2-3 hashtags. On a new line write: IMAGE: [5-word image description]",
              temperature: "0.4",
              maxTokens: "400",
              outputField: "postText",
            },
          },
        },
        {
          id: "node_image",
          type: "image_fetcher",
          position: { x: 590, y: 100 },
          data: {
            nodeName: "image_fetcher",
            displayName: "Find Relevant Image",
            hasTarget: true,
            hasSource: true,
            params: {
              query: "{{outputs.node_ai.postText}}",
              source: "auto",
              width: "1280",
              height: "720",
            },
          },
        },
        {
          id: "node_linkedin",
          type: "linkedin",
          position: { x: 860, y: 200 },
          data: {
            nodeName: "linkedin",
            displayName: "Post to LinkedIn",
            hasTarget: true,
            hasSource: true,
            params: {
              text: "{{outputs.node_ai.postText}}",
              visibility: "PUBLIC",
              imageUrl: "{{outputs.node_image.imageUrl}}",
            },
          },
        },
      ],
      edges: [
        { id: "e1", source: "node_fetch_news", target: "node_ai" },
        { id: "e2", source: "node_ai", target: "node_image" },
        { id: "e3", source: "node_ai", target: "node_linkedin" },
        { id: "e4", source: "node_image", target: "node_linkedin" },
      ],
    },
  },
  {
    id: "tpl_registration_to_calendar",
    name: "Registration Email → Calendar Reminder",
    description:
      "Watches your inbox for registration confirmation emails, uses AI to extract the event name and date, then automatically creates a Google Calendar event with a reminder.",
    graph: {
      nodes: [
        {
          id: "node_reg_1",
          type: "email_trigger",
          position: { x: 100, y: 200 },
          data: {
            nodeName: "email_trigger",
            displayName: "Email: Watch for Registration",
            hasTarget: false,
            hasSource: true,
            params: {
              mailbox: "INBOX",
              filterSubject: "registration",
              markSeen: "true",
            },
          },
        },
        {
          id: "node_reg_2",
          type: "ai",
          position: { x: 400, y: 200 },
          data: {
            nodeName: "ai",
            displayName: "AI: Extract Event Details",
            hasTarget: true,
            hasSource: true,
            params: {
              model: "google/gemma-4-31b-it:free",
              systemPrompt:
                "You are an assistant that extracts event information from registration or booking confirmation emails. Always respond with ONLY a valid JSON object — no markdown, no explanation, no code fences. The JSON must have exactly these keys: \"eventName\" (string — the name/title of the event or conference), \"eventDate\" (string in YYYY-MM-DD format — look for keywords like Date:, scheduled for, on, happening on), \"eventTime\" (string in HH:MM 24h format — look for keywords like Time:, starts at, from, onwards; convert AM/PM to 24h; use \"09:00\" if not found), \"eventDescription\" (string — a short 1-sentence summary including venue if available). If you cannot determine a value, use an empty string.",
              prompt:
                "Extract the event name, date, time, and a short description from this registration confirmation email.\n\nSubject: {{outputs.node_reg_1.subject}}\n\nBody:\n{{outputs.node_reg_1.textBody}}",
              temperature: "0.1",
              maxTokens: "300",
              outputField: "eventDetails",
            },
          },
        },
        {
          id: "node_reg_3",
          type: "google_calendar",
          position: { x: 700, y: 200 },
          data: {
            nodeName: "google_calendar",
            displayName: "Calendar: Create Event + Reminder",
            hasTarget: true,
            hasSource: true,
            params: {
              action: "createEvent",
              calendarId: "primary",
              summary: "{{outputs.node_reg_2.eventDetails.eventName}}",
              description:
                "Auto-added from registration email.\n\n{{outputs.node_reg_2.eventDetails.eventDescription}}\n\nOriginal email subject: {{outputs.node_reg_1.subject}}",
              startDateTime:
                "{{outputs.node_reg_2.eventDetails.eventDate}}T{{outputs.node_reg_2.eventDetails.eventTime}}:00",
              endDateTime:
                "{{outputs.node_reg_2.eventDetails.eventDate}}T{{outputs.node_reg_2.eventDetails.eventTime}}:00",
              location: "{{outputs.node_reg_2.eventDetails.eventDescription}}",
              timeZone: "Asia/Kolkata",
              reminderMinutes: "60",
            },
          },
        },
      ],
      edges: [
        { id: "e_reg_1_2", source: "node_reg_1", target: "node_reg_2" },
        { id: "e_reg_2_3", source: "node_reg_2", target: "node_reg_3" },
      ],
    },
  },
];

// ─── Templates ─────────────────────────────────────────────────────────────────

router.get("/templates", (req, res) => {
  res.json(TEMPLATES.map(({ id, name, description }) => ({ id, name, description })));
});

// ─── Saved Templates (must be before /templates/:id to avoid route conflict) ──

router.get("/templates/saved", async (req, res) => {
  const tenantId = getTenantId(req);
  // Show templates belonging to this tenant OR any public template
  const result = await query(
    "SELECT id, name, description, is_public, created_at, updated_at FROM templates WHERE tenant_id = $1 OR is_public = true ORDER BY updated_at DESC",
    [tenantId]
  );
  res.json(result.rows);
});

router.get("/templates/saved/public", async (req, res) => {
  const result = await query(
    "SELECT id, name, description, created_at FROM templates WHERE is_public = true ORDER BY created_at DESC"
  );
  res.json(result.rows);
});

router.get("/templates/saved/:id", async (req, res) => {
  const result = await query("SELECT * FROM templates WHERE id = $1", [req.params.id]);
  if (!result.rows.length) return res.status(404).json({ error: "Template not found" });
  res.json(result.rows[0]);
});

router.delete("/templates/saved/:id", async (req, res) => {
  await query("DELETE FROM templates WHERE id = $1", [req.params.id]);
  res.status(204).end();
});

router.get("/templates/:id", (req, res) => {
  const tpl = TEMPLATES.find((t) => t.id === req.params.id);
  if (!tpl) return res.status(404).json({ error: "Template not found" });
  res.json(tpl);
});

// ─── Workflows CRUD ────────────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  const tenantId = getTenantId(req);
  const result = await query(
    "SELECT id, name, created_at, updated_at FROM workflows WHERE tenant_id = $1 ORDER BY updated_at DESC",
    [tenantId]
  );
  res.json(result.rows);
});

router.get("/:id", async (req, res) => {
  const tenantId = getTenantId(req);
  const result = await query("SELECT * FROM workflows WHERE id = $1 AND tenant_id = $2", [req.params.id, tenantId]);
  if (!result.rows.length) return res.status(404).json({ error: "Not found" });
  res.json(result.rows[0]);
});

router.post("/", async (req, res) => {
  const { name, graph } = req.body;
  const tenantId = getTenantId(req);
  const result = await query(
    "INSERT INTO workflows (name, graph, tenant_id) VALUES ($1, $2, $3) RETURNING *",
    [name || "Untitled Workflow", JSON.stringify(graph || { nodes: [], edges: [] }), tenantId]
  );
  res.status(201).json(result.rows[0]);
});

router.put("/:id", async (req, res) => {
  const { name, graph } = req.body;
  const tenantId = getTenantId(req);
  const result = await query(
    "UPDATE workflows SET name = COALESCE($1, name), graph = COALESCE($2, graph), updated_at = now() WHERE id = $3 AND tenant_id = $4 RETURNING *",
    [name, graph ? JSON.stringify(graph) : null, req.params.id, tenantId]
  );
  if (!result.rows.length) return res.status(404).json({ error: "Not found" });
  res.json(result.rows[0]);
});

// Rename workflow
router.patch("/:id/rename", async (req, res) => {
  const { name } = req.body;
  const tenantId = getTenantId(req);
  if (!name?.trim()) return res.status(400).json({ error: "Name is required" });
  const result = await query(
    "UPDATE workflows SET name = $1, updated_at = now() WHERE id = $2 AND tenant_id = $3 RETURNING id, name, updated_at",
    [name.trim(), req.params.id, tenantId]
  );
  if (!result.rows.length) return res.status(404).json({ error: "Not found" });
  res.json(result.rows[0]);
});

// Duplicate workflow
router.post("/:id/duplicate", async (req, res) => {
  const tenantId = getTenantId(req);
  const original = await query("SELECT * FROM workflows WHERE id = $1 AND tenant_id = $2", [req.params.id, tenantId]);
  if (!original.rows.length) return res.status(404).json({ error: "Not found" });

  const wf = original.rows[0];
  const result = await query(
    "INSERT INTO workflows (name, graph, tenant_id) VALUES ($1, $2, $3) RETURNING *",
    [`${wf.name} (copy)`, wf.graph, tenantId]
  );
  res.status(201).json(result.rows[0]);
});

router.delete("/:id", async (req, res) => {
  const tenantId = getTenantId(req);
  await query("DELETE FROM workflows WHERE id = $1 AND tenant_id = $2", [req.params.id, tenantId]);
  res.status(204).end();
});

// ─── Execute ──────────────────────────────────────────────────────────────────

router.post("/:id/execute", async (req, res) => {
  const wf = await query("SELECT * FROM workflows WHERE id = $1", [req.params.id]);
  if (!wf.rows.length) return res.status(404).json({ error: "Not found" });

  const payload = req.body?.payload || {};
  // Capture session ID for Google OAuth auto-injection
  const sessionId = req.headers["x-session-id"] || req.body?.sessionId || null;

  const execResult = await query(
    `INSERT INTO executions (workflow_id, status, trigger, payload)
     VALUES ($1, 'queued', 'manual', $2::jsonb) RETURNING id`,
    [req.params.id, JSON.stringify(payload)]
  );
  const executionId = execResult.rows[0].id;

  enqueueExecution(req.params.id, executionId, payload, { sessionId }).catch((err) =>
    console.error("Execution failed:", err.message)
  );

  res.json({ executionId, status: "queued" });
});

router.get("/:id/executions", async (req, res) => {
  const result = await query(
    "SELECT * FROM executions WHERE workflow_id = $1 ORDER BY created_at DESC LIMIT 50",
    [req.params.id]
  );
  res.json(result.rows);
});

// ─── Template Publishing ─────────────────────────────────────────────────────

router.post("/:id/save-template", async (req, res) => {
  const { name, description, isPublic } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: "Template name is required" });
  const tenantId = getTenantId(req);
  const createdBy = req.user?.sub || null;

  const wf = await query("SELECT * FROM workflows WHERE id = $1 AND tenant_id = $2", [req.params.id, tenantId]);
  if (!wf.rows.length) return res.status(404).json({ error: "Workflow not found" });

  // Strip any credential data from graph nodes before saving template (security)
  const safeGraph = stripCredentials(wf.rows[0].graph);

  const result = await query(
    "INSERT INTO templates (name, description, graph, is_public, tenant_id, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *",
    [name.trim(), description || "", JSON.stringify(safeGraph), isPublic === true, tenantId, createdBy]
  );

  res.status(201).json(result.rows[0]);
});

// Remove any credential fields from node params before saving as template
function stripCredentials(graph) {
  if (!graph || !graph.nodes) return graph;
  const CRED_KEYS = ["apiKey", "accessToken", "clientSecret", "password", "token", "secret", "privateKey"];
  return {
    ...graph,
    nodes: graph.nodes.map(node => ({
      ...node,
      data: {
        ...node.data,
        params: Object.fromEntries(
          Object.entries(node.data?.params || {}).filter(
            ([k]) => !CRED_KEYS.some(ck => k.toLowerCase().includes(ck.toLowerCase()))
          )
        ),
      },
    })),
  };
}

export default router;
