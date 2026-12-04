export default {
  name: "google_calendar",
  displayName: "Google Calendar",
  description: "List events, create events, and manage Google Calendar",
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
      name: "listEvents",
      displayName: "List Events",
      fields: [
        { name: "calendarId", type: "string", required: false, placeholder: "primary", default: "primary" },
        { name: "maxResults", type: "string", required: false, placeholder: "10", default: "10" },
        { name: "timeMin", type: "string", required: false, placeholder: "2024-01-01T00:00:00Z or {{$today}}" },
        { name: "timeMax", type: "string", required: false, placeholder: "2024-12-31T23:59:59Z" },
        { name: "query", type: "string", required: false, placeholder: "Search term (optional)" },
      ],
    },
    {
      name: "createEvent",
      displayName: "Create Event",
      fields: [
        { name: "calendarId", type: "string", required: false, placeholder: "primary", default: "primary" },
        { name: "summary", type: "string", required: true, placeholder: "Team Standup" },
        { name: "description", type: "text", required: false, placeholder: "Event description" },
        { name: "startDateTime", type: "string", required: true, placeholder: "2024-01-15T09:00:00" },
        { name: "endDateTime", type: "string", required: true, placeholder: "2024-01-15T10:00:00" },
        { name: "timeZone", type: "string", required: false, placeholder: "Asia/Kolkata", default: "UTC" },
        { name: "attendees", type: "string", required: false, placeholder: "alice@example.com, bob@example.com" },
        { name: "reminderMinutes", type: "string", required: false, default: "30", placeholder: "30", description: "Popup reminder X minutes before the event. Leave blank to disable." },
      ],
    },
    {
      name: "deleteEvent",
      displayName: "Delete Event",
      fields: [
        { name: "calendarId", type: "string", required: false, placeholder: "primary", default: "primary" },
        { name: "eventId", type: "string", required: true, placeholder: "Event ID to delete" },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const token = credentials?.accessToken;
    if (!token) throw new Error("Google Calendar requires an OAuth2 access token");

    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    const base = "https://www.googleapis.com/calendar/v3";

    switch (params.action || context.inputs?.action || "listEvents") {
      case "listEvents": {
        const calId = encodeURIComponent(params.calendarId || "primary");
        let url = `${base}/calendars/${calId}/events?maxResults=${params.maxResults || 10}&singleEvents=true&orderBy=startTime`;
        if (params.timeMin) url += `&timeMin=${encodeURIComponent(params.timeMin)}`;
        if (params.timeMax) url += `&timeMax=${encodeURIComponent(params.timeMax)}`;
        if (params.query) url += `&q=${encodeURIComponent(params.query)}`;

        const res = await fetch(url, { headers });
        const json = await res.json();
        if (!res.ok) throw new Error(`Calendar listEvents failed: ${json.error?.message || res.statusText}`);
        return { events: json.items, summary: json.summary };
      }

      case "createEvent": {
        const calId = encodeURIComponent(params.calendarId || "primary");
        const attendees = params.attendees
          ? params.attendees.split(",").map((e) => ({ email: e.trim() })).filter((e) => e.email)
          : [];

        // Auto-fix zero-duration events: if end == start or end is missing, add 1 hour
        let startDT = params.startDateTime;
        let endDT = params.endDateTime;
        if (!endDT || endDT === startDT) {
          try {
            const startMs = new Date(startDT).getTime();
            if (!isNaN(startMs)) {
              endDT = new Date(startMs + 60 * 60 * 1000).toISOString().replace("Z", "");
            } else {
              endDT = startDT; // fallback — let Google reject if still invalid
            }
          } catch {
            endDT = startDT;
          }
        }

        const body = {
          summary: params.summary,
          description: params.description || "",
          start: { dateTime: startDT, timeZone: params.timeZone || "UTC" },
          end: { dateTime: endDT, timeZone: params.timeZone || "UTC" },
        };
        if (attendees.length) body.attendees = attendees;

        // Add popup reminder if reminderMinutes is set
        const reminderMins = parseInt(params.reminderMinutes, 10);
        if (!isNaN(reminderMins) && reminderMins >= 0) {
          body.reminders = {
            useDefault: false,
            overrides: [{ method: "popup", minutes: reminderMins }],
          };
        }

        const res = await fetch(`${base}/calendars/${calId}/events`, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(`Calendar createEvent failed: ${json.error?.message || res.statusText}`);
        return { event: json };
      }


      case "deleteEvent": {
        const calId = encodeURIComponent(params.calendarId || "primary");
        if (!params.eventId) throw new Error("eventId is required");
        const res = await fetch(`${base}/calendars/${calId}/events/${encodeURIComponent(params.eventId)}`, {
          method: "DELETE",
          headers,
        });
        if (!res.ok && res.status !== 404) {
          const json = await res.json().catch(() => ({}));
          throw new Error(`Calendar deleteEvent failed: ${json.error?.message || res.statusText}`);
        }
        return { deleted: true, eventId: params.eventId };
      }

      default:
        throw new Error(`Unknown action: ${params.action}`);
    }
  },
};
