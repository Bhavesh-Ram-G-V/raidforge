import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import https from "https";
import { query } from "../db/index.js";
import crypto from "crypto";

const router = Router();

// ─── Encryption helpers (shared) ─────────────────────────────────────────────
const ALGORITHM = "aes-256-gcm";

/** Derive a 32-byte key from the master secret + a per-use salt string */
function deriveKey(salt) {
  return crypto.scryptSync(
    process.env.CREDENTIAL_ENCRYPTION_KEY || "change-me-to-a-real-secret-in-production",
    salt,
    32
  );
}

function encrypt(data, salt = "salt-oauth") {
  const key = deriveKey(salt);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const json = JSON.stringify(data);
  let encrypted = cipher.update(json, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");
  return JSON.stringify({ iv: iv.toString("hex"), authTag, data: encrypted });
}

function decrypt(text, salt = "salt-oauth") {
  const key = deriveKey(salt);
  const { iv, authTag, data } = JSON.parse(text);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(iv, "hex"));
  decipher.setAuthTag(Buffer.from(authTag, "hex"));
  let decrypted = decipher.update(data, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return JSON.parse(decrypted);
}

// ─── User OAuth App Credentials (BYOA) ───────────────────────────────────────
// Each user stores their own developer app Client ID + Secret in the DB,
// encrypted at rest. These replace the server-level .env variables entirely.

async function saveAppCreds(sessionId, provider, clientId, clientSecret) {
  const encrypted = encrypt({ clientId, clientSecret }, `salt-app-creds-${provider}`);
  await query(
    `INSERT INTO user_oauth_apps (session_id, provider, encrypted_app_creds)
     VALUES ($1, $2, $3)
     ON CONFLICT (session_id, provider) DO UPDATE
       SET encrypted_app_creds = $3, updated_at = now()`,
    [sessionId, provider, encrypted]
  );
}

async function getAppCreds(sessionId, provider) {
  if (!sessionId) return null;
  const result = await query(
    "SELECT encrypted_app_creds FROM user_oauth_apps WHERE session_id = $1 AND provider = $2",
    [sessionId, provider]
  );
  if (!result.rows.length) return null;
  return decrypt(result.rows[0].encrypted_app_creds, `salt-app-creds-${provider}`);
}

async function deleteAppCreds(sessionId, provider) {
  await query(
    "DELETE FROM user_oauth_apps WHERE session_id = $1 AND provider = $2",
    [sessionId, provider]
  );
}

// ─── Generic OAuth token helpers ─────────────────────────────────────────────

export async function saveOAuthTokens(sessionId, provider, tokens, meta = {}) {
  const encrypted = encrypt(tokens);
  await query(
    `INSERT INTO oauth_tokens (session_id, provider, encrypted_tokens, user_email, user_name, user_id, extra_data)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (session_id, provider) DO UPDATE
       SET encrypted_tokens = $3,
           user_email  = COALESCE($4, oauth_tokens.user_email),
           user_name   = COALESCE($5, oauth_tokens.user_name),
           user_id     = COALESCE($6, oauth_tokens.user_id),
           extra_data  = COALESCE($7, oauth_tokens.extra_data),
           updated_at  = now()`,
    [
      sessionId,
      provider,
      encrypted,
      meta.email || null,
      meta.name  || null,
      meta.userId || null,
      meta.extraData ? JSON.stringify(meta.extraData) : null,
    ]
  );
}

export async function getOAuthTokens(sessionId, provider) {
  if (!sessionId) return null;
  const result = await query(
    `SELECT encrypted_tokens, user_email, user_name, user_id, extra_data
     FROM oauth_tokens WHERE session_id = $1 AND provider = $2`,
    [sessionId, provider]
  );
  if (!result.rows.length) return null;
  const row = result.rows[0];
  const tokens = decrypt(row.encrypted_tokens);
  return {
    ...tokens,
    email:     row.user_email,
    name:      row.user_name,
    userId:    row.user_id,
    extraData: row.extra_data ? JSON.parse(row.extra_data) : null,
  };
}

// ─── Google token helpers ─────────────────────────────────────────────────────

export async function saveGoogleTokens(sessionId, tokens, userInfo = {}) {
  const encrypted = encrypt(tokens, "salt-google");
  await query(
    `INSERT INTO google_tokens (session_id, encrypted_tokens, google_email, google_name)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (session_id) DO UPDATE
       SET encrypted_tokens = $2,
           google_email = COALESCE($3, google_tokens.google_email),
           google_name  = COALESCE($4, google_tokens.google_name),
           updated_at   = now()`,
    [sessionId, encrypted, userInfo.email || null, userInfo.name || null]
  );
}

export async function getGoogleTokens(sessionId) {
  if (!sessionId) return null;
  const result = await query(
    "SELECT encrypted_tokens, google_email, google_name FROM google_tokens WHERE session_id = $1",
    [sessionId]
  );
  if (!result.rows.length) return null;
  const tokens = decrypt(result.rows[0].encrypted_tokens, "salt-google");
  return { ...tokens, email: result.rows[0].google_email, name: result.rows[0].google_name };
}

export async function getValidGoogleAccessToken(sessionId) {
  const stored = await getGoogleTokens(sessionId);
  if (!stored) return null;
  const expiryDate = stored.expiry_date;
  if (expiryDate && expiryDate - Date.now() > 5 * 60 * 1000) return stored.access_token;
  if (!stored.refresh_token) return null;
  try {
    const appCreds = await getAppCreds(sessionId, "google");
    if (!appCreds) return null;
    const redirectUri = `${process.env.BACKEND_URL || "http://localhost:3001"}/api/auth/google/callback`;
    const agent = new https.Agent({ family: 4 });
    const client = new OAuth2Client({ clientId: appCreds.clientId, clientSecret: appCreds.clientSecret, redirectUri, transporterOptions: { agent } });
    client.setCredentials({ refresh_token: stored.refresh_token });
    const { credentials } = await client.refreshAccessToken();
    const merged = { ...stored, ...credentials };
    await saveGoogleTokens(sessionId, merged, { email: stored.email, name: stored.name });
    return merged.access_token;
  } catch (err) {
    console.error("Failed to refresh Google token:", err.message);
    return null;
  }
}

// ─── LinkedIn helpers ─────────────────────────────────────────────────────────

export async function getValidLinkedInToken(sessionId) {
  const stored = await getOAuthTokens(sessionId, "linkedin");
  if (!stored?.access_token) return null;
  if (stored.expires_at && Date.now() > stored.expires_at - 5 * 60 * 1000) return null;
  return stored;
}

// ─── Facebook helpers ─────────────────────────────────────────────────────────

export async function getValidFacebookToken(sessionId) {
  const stored = await getOAuthTokens(sessionId, "facebook");
  if (!stored?.access_token) return null;
  return stored;
}

// ═══════════════════════════════════════════════════════════════════════════════
// APP-CREDS ROUTES (BYOA: save/check/delete per-user developer app credentials)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * POST /api/auth/app-creds/:provider
 * Body: { sessionId, clientId, clientSecret }
 * Saves the user's own OAuth app credentials for a provider.
 */
router.post("/app-creds/:provider", async (req, res) => {
  const { provider } = req.params;
  const { sessionId, clientId, clientSecret } = req.body;

  if (!["google", "linkedin", "facebook"].includes(provider)) {
    return res.status(400).json({ error: "Unknown provider" });
  }
  if (!sessionId) return res.status(400).json({ error: "sessionId required" });
  if (!clientId || !clientSecret) {
    return res.status(400).json({ error: "clientId and clientSecret are required" });
  }

  try {
    await saveAppCreds(sessionId, provider, clientId.trim(), clientSecret.trim());
    res.json({ success: true, provider });
  } catch (err) {
    console.error("saveAppCreds error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/auth/app-creds/:provider
 * Query: ?sessionId=...
 * Returns { configured: true/false } — never returns the actual secret.
 */
router.get("/app-creds/:provider", async (req, res) => {
  const { provider } = req.params;
  const sessionId = req.query.sessionId || req.headers["x-session-id"];

  if (!["google", "linkedin", "facebook"].includes(provider)) {
    return res.status(400).json({ error: "Unknown provider" });
  }
  if (!sessionId) return res.json({ configured: false });

  try {
    const creds = await getAppCreds(sessionId, provider);
    res.json({ configured: !!creds });
  } catch {
    res.json({ configured: false });
  }
});

/**
 * DELETE /api/auth/app-creds/:provider
 * Body: { sessionId }
 * Removes app credentials and any connected OAuth tokens for that provider.
 */
router.delete("/app-creds/:provider", async (req, res) => {
  const { provider } = req.params;
  const sessionId = req.body?.sessionId || req.query.sessionId || req.headers["x-session-id"];

  if (!["google", "linkedin", "facebook"].includes(provider)) {
    return res.status(400).json({ error: "Unknown provider" });
  }
  if (!sessionId) return res.status(400).json({ error: "sessionId required" });

  try {
    await deleteAppCreds(sessionId, provider);
    if (provider === "google") {
      await query("DELETE FROM google_tokens WHERE session_id = $1", [sessionId]);
    } else {
      await query("DELETE FROM oauth_tokens WHERE session_id = $1 AND provider = $2", [sessionId, provider]);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// GOOGLE ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/drive",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/documents",
  "https://www.googleapis.com/auth/youtube.force-ssl",
  "https://www.googleapis.com/auth/youtube.readonly",
  "openid",
  "email",
  "profile",
];

router.get("/google", async (req, res) => {
  const sessionId = req.query.sessionId;
  if (!sessionId) return res.status(400).json({ error: "sessionId required" });

  const appCreds = await getAppCreds(sessionId, "google");
  if (!appCreds) {
    return res.status(400).json({ error: "app_not_configured", provider: "google" });
  }

  const redirectUri = `${process.env.BACKEND_URL || "http://localhost:3001"}/api/auth/google/callback`;
  const client = new OAuth2Client(appCreds.clientId, appCreds.clientSecret, redirectUri);
  const url = client.generateAuthUrl({
    access_type: "offline",
    scope: GOOGLE_SCOPES,
    prompt: "consent",
    state: sessionId,
  });
  res.redirect(url);
});

router.get("/google/callback", async (req, res) => {
  const { code, state: sessionId, error } = req.query;
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";

  if (error) return res.redirect(`${frontendUrl}?google_auth=error&reason=${encodeURIComponent(error)}`);
  if (!code || !sessionId) return res.redirect(`${frontendUrl}?google_auth=error&reason=missing_params`);

  try {
    const appCreds = await getAppCreds(sessionId, "google");
    if (!appCreds) {
      return res.redirect(`${frontendUrl}?google_auth=error&reason=app_not_configured`);
    }

    const redirectUri = `${process.env.BACKEND_URL || "http://localhost:3001"}/api/auth/google/callback`;
    const agent = new https.Agent({ family: 4 });
    const client = new OAuth2Client({ clientId: appCreds.clientId, clientSecret: appCreds.clientSecret, redirectUri, transporterOptions: { agent } });
    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);

    let userInfo = {};
    try {
      const infoRes = await client.request({ url: "https://www.googleapis.com/oauth2/v2/userinfo" });
      if (infoRes.data) userInfo = infoRes.data;
    } catch { /* non-critical */ }

    await saveGoogleTokens(sessionId, tokens, { email: userInfo.email, name: userInfo.name });
    res.redirect(
      `${frontendUrl}?google_auth=success&email=${encodeURIComponent(userInfo.email || "")}&name=${encodeURIComponent(userInfo.name || "")}`
    );
  } catch (err) {
    console.error("Google OAuth callback error:", err.message);
    res.redirect(`${frontendUrl}?google_auth=error&reason=${encodeURIComponent(err.message)}`);
  }
});

router.get("/google/status", async (req, res) => {
  const sessionId = req.query.sessionId || req.headers["x-session-id"];
  if (!sessionId) return res.json({ connected: false });
  try {
    const stored = await getGoogleTokens(sessionId);
    if (!stored) return res.json({ connected: false });
    res.json({ connected: true, email: stored.email, name: stored.name });
  } catch {
    res.json({ connected: false });
  }
});

router.post("/google/disconnect", async (req, res) => {
  const sessionId = req.query.sessionId || req.body?.sessionId || req.headers["x-session-id"];
  if (!sessionId) return res.status(400).json({ error: "sessionId required" });
  try {
    const stored = await getGoogleTokens(sessionId);
    if (stored?.access_token) {
      fetch(`https://oauth2.googleapis.com/revoke?token=${stored.access_token}`, { method: "POST" }).catch(() => {});
    }
    await query("DELETE FROM google_tokens WHERE session_id = $1", [sessionId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// LINKEDIN ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

router.get("/linkedin", async (req, res) => {
  const sessionId = req.query.sessionId;
  if (!sessionId) return res.status(400).json({ error: "sessionId required" });

  const appCreds = await getAppCreds(sessionId, "linkedin");
  if (!appCreds) {
    return res.status(400).json({ error: "app_not_configured", provider: "linkedin" });
  }

  const redirectUri = `${process.env.BACKEND_URL || "http://localhost:3001"}/api/auth/linkedin/callback`;
  // Note: "openid profile email" scopes require the "Sign In with LinkedIn using OpenID Connect"
  // product to be enabled on your LinkedIn app. Using classic scopes instead which work with
  // any app that has "Share on LinkedIn" enabled.
  const scopes = "r_liteprofile r_emailaddress w_member_social";

  const params = new URLSearchParams({
    response_type: "code",
    client_id: appCreds.clientId,
    redirect_uri: redirectUri,
    scope: scopes,
    state: sessionId,
  });

  res.redirect(`https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`);
});

router.get("/linkedin/callback", async (req, res) => {
  const { code, state: sessionId, error, error_description } = req.query;
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";

  if (error) {
    return res.redirect(
      `${frontendUrl}?linkedin_auth=error&reason=${encodeURIComponent(error_description || error)}`
    );
  }
  if (!code || !sessionId) {
    return res.redirect(`${frontendUrl}?linkedin_auth=error&reason=missing_params`);
  }

  try {
    const appCreds = await getAppCreds(sessionId, "linkedin");
    if (!appCreds) {
      return res.redirect(`${frontendUrl}?linkedin_auth=error&reason=app_not_configured`);
    }

    const redirectUri = `${process.env.BACKEND_URL || "http://localhost:3001"}/api/auth/linkedin/callback`;

    const tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: appCreds.clientId,
        client_secret: appCreds.clientSecret,
      }),
    });

    if (!tokenRes.ok) {
      const err = await tokenRes.text();
      throw new Error(`LinkedIn token exchange failed: ${err}`);
    }

    const tokens = await tokenRes.json();
    tokens.expires_at = Date.now() + (tokens.expires_in || 5184000) * 1000;

    let userInfo = {};
    try {
      // Use classic LinkedIn v2 endpoints (works without openid scope)
      const meRes = await fetch(
        "https://api.linkedin.com/v2/me?projection=(id,firstName,lastName)",
        { headers: { Authorization: `Bearer ${tokens.access_token}`, "X-Restli-Protocol-Version": "2.0.0" } }
      );
      if (meRes.ok) {
        const me = await meRes.json();
        const firstName = me.firstName?.localized?.[Object.keys(me.firstName?.localized || {})[0]] || "";
        const lastName  = me.lastName?.localized?.[Object.keys(me.lastName?.localized  || {})[0]] || "";
        userInfo.name   = `${firstName} ${lastName}`.trim();
        userInfo.userId = me.id;
      }

      const emailRes = await fetch(
        "https://api.linkedin.com/v2/emailAddress?q=members&projection=(elements*(handle~))",
        { headers: { Authorization: `Bearer ${tokens.access_token}`, "X-Restli-Protocol-Version": "2.0.0" } }
      );
      if (emailRes.ok) {
        const emailData = await emailRes.json();
        userInfo.email = emailData?.elements?.[0]?.["handle~"]?.emailAddress || null;
      }
    } catch { /* non-critical */ }

    let personUrn = userInfo.userId ? `urn:li:person:${userInfo.userId}` : null;

    await saveOAuthTokens(sessionId, "linkedin", tokens, {
      email: userInfo.email,
      name: userInfo.name,
      userId: userInfo.userId,
      extraData: { personUrn },
    });

    res.redirect(
      `${frontendUrl}?linkedin_auth=success&email=${encodeURIComponent(userInfo.email || "")}&name=${encodeURIComponent(userInfo.name || "")}&urn=${encodeURIComponent(personUrn || "")}`
    );
  } catch (err) {
    console.error("LinkedIn OAuth callback error:", err.message);
    res.redirect(`${frontendUrl}?linkedin_auth=error&reason=${encodeURIComponent(err.message)}`);
  }
});

router.get("/linkedin/status", async (req, res) => {
  const sessionId = req.query.sessionId || req.headers["x-session-id"];
  if (!sessionId) return res.json({ connected: false });
  try {
    const stored = await getOAuthTokens(sessionId, "linkedin");
    if (!stored?.access_token) return res.json({ connected: false });
    res.json({
      connected: true,
      email: stored.email,
      name: stored.name,
      personUrn: stored.extraData?.personUrn || null,
    });
  } catch {
    res.json({ connected: false });
  }
});

router.post("/linkedin/disconnect", async (req, res) => {
  const sessionId = req.query.sessionId || req.body?.sessionId || req.headers["x-session-id"];
  if (!sessionId) return res.status(400).json({ error: "sessionId required" });
  try {
    await query("DELETE FROM oauth_tokens WHERE session_id = $1 AND provider = 'linkedin'", [sessionId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// FACEBOOK / INSTAGRAM ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

router.get("/facebook", async (req, res) => {
  const sessionId = req.query.sessionId;
  if (!sessionId) return res.status(400).json({ error: "sessionId required" });

  const appCreds = await getAppCreds(sessionId, "facebook");
  if (!appCreds) {
    return res.status(400).json({ error: "app_not_configured", provider: "facebook" });
  }

  const redirectUri = `${process.env.BACKEND_URL || "http://localhost:3001"}/api/auth/facebook/callback`;
  const defaultScope = "public_profile,pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish";
  const scope = req.query.scope || appCreds.scope || defaultScope;

  const params = new URLSearchParams({
    client_id: appCreds.clientId,
    redirect_uri: redirectUri,
    scope,
    state: sessionId,
    response_type: "code",
    auth_type: "rerequest",
  });

  res.redirect(`https://www.facebook.com/v19.0/dialog/oauth?${params.toString()}`);
});

router.get("/facebook/callback", async (req, res) => {
  const { code, state: sessionId, error, error_description } = req.query;
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";

  if (error) {
    return res.redirect(
      `${frontendUrl}?facebook_auth=error&reason=${encodeURIComponent(error_description || error)}`
    );
  }
  if (!code || !sessionId) {
    return res.redirect(`${frontendUrl}?facebook_auth=error&reason=missing_params`);
  }

  try {
    const appCreds = await getAppCreds(sessionId, "facebook");
    if (!appCreds) {
      return res.redirect(`${frontendUrl}?facebook_auth=error&reason=app_not_configured`);
    }

    const redirectUri = `${process.env.BACKEND_URL || "http://localhost:3001"}/api/auth/facebook/callback`;

    const tokenUrl = new URL("https://graph.facebook.com/v19.0/oauth/access_token");
    tokenUrl.searchParams.set("client_id", appCreds.clientId);
    tokenUrl.searchParams.set("client_secret", appCreds.clientSecret);
    tokenUrl.searchParams.set("redirect_uri", redirectUri);
    tokenUrl.searchParams.set("code", code);

    const tokenRes = await fetch(tokenUrl.toString());
    if (!tokenRes.ok) {
      const err = await tokenRes.text();
      throw new Error(`Facebook token exchange failed: ${err}`);
    }
    const tokenData = await tokenRes.json();
    const shortLivedToken = tokenData.access_token;

    const longLivedUrl = new URL("https://graph.facebook.com/v19.0/oauth/access_token");
    longLivedUrl.searchParams.set("grant_type", "fb_exchange_token");
    longLivedUrl.searchParams.set("client_id", appCreds.clientId);
    longLivedUrl.searchParams.set("client_secret", appCreds.clientSecret);
    longLivedUrl.searchParams.set("fb_exchange_token", shortLivedToken);

    const longRes = await fetch(longLivedUrl.toString());
    const longData = longRes.ok ? await longRes.json() : {};
    const userToken = longData.access_token || shortLivedToken;

    const meRes = await fetch(
      `https://graph.facebook.com/v19.0/me?fields=id,name,email&access_token=${userToken}`
    );
    const meData = meRes.ok ? await meRes.json() : {};

    const pagesRes = await fetch(
      `https://graph.facebook.com/v19.0/me/accounts?access_token=${userToken}&fields=id,name,access_token,instagram_business_account`
    );
    const pagesText = await pagesRes.text();
    console.log("Meta /me/accounts response:", pagesRes.status, pagesText);
    let pagesData = { data: [] };
    try { pagesData = JSON.parse(pagesText); } catch (e) {}
    const pages = pagesData.data || [];

    const pagesWithIg = pages.map((p) => ({
      pageId: p.id,
      pageName: p.name,
      pageAccessToken: p.access_token,
      instagramAccountId: p.instagram_business_account?.id || null,
    }));

    const tokens = {
      access_token: userToken,
      user_id: meData.id,
      expires_at: Date.now() + 60 * 24 * 60 * 60 * 1000,
    };

    await saveOAuthTokens(sessionId, "facebook", tokens, {
      email: meData.email,
      name: meData.name,
      userId: meData.id,
      extraData: { pages: pagesWithIg },
    });

    const pageCount = pagesWithIg.length;
    res.redirect(
      `${frontendUrl}?facebook_auth=success&name=${encodeURIComponent(meData.name || "")}&pages=${pageCount}`
    );
  } catch (err) {
    console.error("Facebook OAuth callback error:", err.message);
    if (err.cause) console.error("Cause:", err.cause);
    console.error(err.stack);
    res.redirect(`${frontendUrl}?facebook_auth=error&reason=${encodeURIComponent(err.message)}`);
  }
});

router.get("/facebook/status", async (req, res) => {
  const sessionId = req.query.sessionId || req.headers["x-session-id"];
  if (!sessionId) return res.json({ connected: false });
  try {
    const stored = await getOAuthTokens(sessionId, "facebook");
    if (!stored?.access_token) return res.json({ connected: false });
    const pages = stored.extraData?.pages || [];
    res.json({
      connected: true,
      name: stored.name,
      email: stored.email,
      pages,
      pageCount: pages.length,
    });
  } catch {
    res.json({ connected: false });
  }
});

router.post("/facebook/disconnect", async (req, res) => {
  const sessionId = req.query.sessionId || req.body?.sessionId || req.headers["x-session-id"];
  if (!sessionId) return res.status(400).json({ error: "sessionId required" });
  try {
    await query("DELETE FROM oauth_tokens WHERE session_id = $1 AND provider = 'facebook'", [sessionId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Status endpoint (all providers at once) ──────────────────────────────────
router.get("/status", async (req, res) => {
  const sessionId = req.query.sessionId || req.headers["x-session-id"];
  if (!sessionId) return res.json({ google: false, linkedin: false, facebook: false });

  try {
    const [google, linkedin, facebook] = await Promise.allSettled([
      getGoogleTokens(sessionId),
      getOAuthTokens(sessionId, "linkedin"),
      getOAuthTokens(sessionId, "facebook"),
    ]);

    const g  = google.status   === "fulfilled" ? google.value   : null;
    const li = linkedin.status === "fulfilled" ? linkedin.value : null;
    const fb = facebook.status === "fulfilled" ? facebook.value : null;

    res.json({
      google:   { connected: !!g?.access_token,  email: g?.email,  name: g?.name  },
      linkedin: { connected: !!li?.access_token, email: li?.email, name: li?.name, personUrn: li?.extraData?.personUrn },
      facebook: { connected: !!fb?.access_token, name: fb?.name,  pages: fb?.extraData?.pages || [] },
    });
  } catch {
    res.json({ google: { connected: false }, linkedin: { connected: false }, facebook: { connected: false } });
  }
});

export default router;
