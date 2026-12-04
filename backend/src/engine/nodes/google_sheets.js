export default {
  name: "google_sheets",
  displayName: "Google Sheets",
  description: "Read, write, and update Google Sheets data",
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
      name: "readRows",
      displayName: "Read Rows",
      fields: [
        { name: "spreadsheetId", type: "string", required: true, placeholder: "Spreadsheet ID from URL" },
        { name: "range", type: "string", required: true, placeholder: "Sheet1!A1:D10", default: "Sheet1!A1:Z1000" },
      ],
    },
    {
      name: "appendRows",
      displayName: "Append Rows",
      fields: [
        { name: "spreadsheetId", type: "string", required: true, placeholder: "Spreadsheet ID from URL" },
        { name: "range", type: "string", required: true, placeholder: "Sheet1!A:D", default: "Sheet1!A:D" },
        { name: "values", type: "json", required: true, placeholder: '[["col1","col2","col3"],["val1","val2","val3"]]' },
      ],
    },
    {
      name: "updateRow",
      displayName: "Update Row",
      fields: [
        { name: "spreadsheetId", type: "string", required: true, placeholder: "Spreadsheet ID from URL" },
        { name: "range", type: "string", required: true, placeholder: "Sheet1!A2:D2" },
        { name: "values", type: "json", required: true, placeholder: '["newVal1","newVal2","newVal3"]' },
      ],
    },
    {
      name: "clearRange",
      displayName: "Clear Range",
      fields: [
        { name: "spreadsheetId", type: "string", required: true, placeholder: "Spreadsheet ID from URL" },
        { name: "range", type: "string", required: true, placeholder: "Sheet1!A1:D10" },
      ],
    },
  ],

  async execute(context, params, credentials) {
    const token = credentials?.accessToken;
    if (!token) throw new Error("Google Sheets requires an OAuth2 access token");

    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    const base = "https://sheets.googleapis.com/v4/spreadsheets";

    switch (params.action || context.inputs?.action || "readRows") {
      case "readRows": {
        if (!params.spreadsheetId) throw new Error("spreadsheetId is required");
        const url = `${base}/${params.spreadsheetId}/values/${encodeURIComponent(params.range)}`;
        const res = await fetch(url, { headers });
        const json = await res.json();
        if (!res.ok) throw new Error(`Sheets readRows failed: ${json.error?.message || res.statusText}`);
        return { values: json.values || [], range: json.range };
      }

      case "appendRows": {
        if (!params.spreadsheetId) throw new Error("spreadsheetId is required");
        let values = params.values;
        if (typeof values === "string") {
          try { values = JSON.parse(values); } catch { throw new Error("values must be a valid JSON array of arrays"); }
        }
        if (!Array.isArray(values)) throw new Error("values must be a JSON array of arrays");

        const url = `${base}/${params.spreadsheetId}/values/${encodeURIComponent(params.range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
        const res = await fetch(url, { method: "POST", headers, body: JSON.stringify({ values, majorDimension: "ROWS" }) });
        const json = await res.json();
        if (!res.ok) throw new Error(`Sheets appendRows failed: ${json.error?.message || res.statusText}`);
        return { updatedRange: json.updatedRange, updatedRows: json.updatedRows };
      }

      case "updateRow": {
        if (!params.spreadsheetId) throw new Error("spreadsheetId is required");
        let values = params.values;
        if (typeof values === "string") {
          try { values = JSON.parse(values); } catch { throw new Error("values must be a valid JSON array"); }
        }
        if (!Array.isArray(values)) throw new Error("values must be a JSON array");

        const url = `${base}/${params.spreadsheetId}/values/${encodeURIComponent(params.range)}?valueInputOption=USER_ENTERED`;
        const res = await fetch(url, { method: "PUT", headers, body: JSON.stringify({ values: [values], majorDimension: "ROWS" }) });
        const json = await res.json();
        if (!res.ok) throw new Error(`Sheets updateRow failed: ${json.error?.message || res.statusText}`);
        return { updatedRange: json.updatedRange, updatedRows: json.updatedRows };
      }

      case "clearRange": {
        if (!params.spreadsheetId) throw new Error("spreadsheetId is required");
        const url = `${base}/${params.spreadsheetId}/values/${encodeURIComponent(params.range)}:clear`;
        const res = await fetch(url, { method: "POST", headers });
        const json = await res.json();
        if (!res.ok) throw new Error(`Sheets clearRange failed: ${json.error?.message || res.statusText}`);
        return { clearedRange: json.clearedRange };
      }

      default:
        throw new Error(`Unknown action: ${params.action}`);
    }
  },
};
