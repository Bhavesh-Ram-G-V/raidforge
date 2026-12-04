import crypto from "crypto";
import { query } from "../db/index.js";

const ALGORITHM = "aes-256-gcm";
const KEY = crypto.scryptSync(
  process.env.CREDENTIAL_ENCRYPTION_KEY || "change-me-to-a-real-secret-in-production",
  "salt",
  32
);

import { getValidGoogleAccessToken, getOAuthTokens } from "../routes/auth.js";

export async function getCredentialsForNode(nodeName, credentialName) {
  if (credentialName === "googleOAuth") {
    try {
      const sessionRes = await query("SELECT session_id FROM google_tokens ORDER BY updated_at DESC LIMIT 1");
      if (sessionRes.rows.length) {
        const sessionId = sessionRes.rows[0].session_id;
        const accessToken = await getValidGoogleAccessToken(sessionId);
        if (accessToken) {
          return { accessToken };
        }
      }
    } catch (err) {
      console.error("Failed to get Google OAuth token for node:", err.message);
    }
  }

  // 1. Try manual credentials table first
  const result = await query(
    "SELECT encrypted_data FROM credentials WHERE type = $1 LIMIT 1",
    [credentialName]
  );
  if (result.rows.length) {
    return decrypt(result.rows[0].encrypted_data);
  }

  // 2. Fallback bridge for Facebook & Instagram OAuth tokens
  if (credentialName === "facebookApi" || credentialName === "facebook") {
    try {
      const sessRes = await query("SELECT session_id FROM oauth_tokens WHERE provider = 'facebook' ORDER BY updated_at DESC LIMIT 1");
      if (sessRes.rows.length) {
        const fbData = await getOAuthTokens(sessRes.rows[0].session_id, "facebook");
        const page = fbData?.extraData?.pages?.[0];
        if (page?.pageAccessToken && page?.pageId) {
          return {
            pageAccessToken: page.pageAccessToken,
            pageId: page.pageId,
          };
        }
      }
    } catch (err) {
      console.error("Failed to fetch Facebook OAuth token for node:", err.message);
    }
  }

  if (credentialName === "instagramApi" || credentialName === "instagram") {
    try {
      const sessRes = await query("SELECT session_id FROM oauth_tokens WHERE provider = 'facebook' ORDER BY updated_at DESC LIMIT 1");
      if (sessRes.rows.length) {
        const fbData = await getOAuthTokens(sessRes.rows[0].session_id, "facebook");
        const page = fbData?.extraData?.pages?.find(p => p.instagramAccountId) || fbData?.extraData?.pages?.[0];
        if (page?.pageAccessToken && page?.instagramAccountId) {
          return {
            accessToken: page.pageAccessToken,
            igUserId: page.instagramAccountId,
          };
        }
      }
    } catch (err) {
      console.error("Failed to fetch Instagram OAuth token for node:", err.message);
    }
  }

  return null;
}

export async function saveCredential(name, type, data) {
  const encrypted = encrypt(data);
  const result = await query(
    `INSERT INTO credentials (name, type, encrypted_data)
     VALUES ($1, $2, $3)
     ON CONFLICT (name, type) DO UPDATE SET encrypted_data = $3, created_at = now()
     RETURNING id, name, type`,
    [name, type, encrypted]
  );
  return result.rows[0];
}

export async function listCredentials() {
  const result = await query("SELECT id, name, type FROM credentials ORDER BY created_at DESC");
  return result.rows;
}

export async function getCredentialById(id) {
  const result = await query("SELECT id, name, type, encrypted_data FROM credentials WHERE id = $1", [id]);
  if (!result.rows.length) return null;
  const row = result.rows[0];
  return { id: row.id, name: row.name, type: row.type, data: decrypt(row.encrypted_data) };
}

export async function deleteCredential(id) {
  await query("DELETE FROM credentials WHERE id = $1", [id]);
}

function encrypt(data) {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  const json = JSON.stringify(data);
  let encrypted = cipher.update(json, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");
  return Buffer.from(JSON.stringify({ iv: iv.toString("hex"), authTag, data: encrypted }));
}

function decrypt(buffer) {
  const { iv, authTag, data } = JSON.parse(buffer.toString());
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, Buffer.from(iv, "hex"));
  decipher.setAuthTag(Buffer.from(authTag, "hex"));
  let decrypted = decipher.update(data, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return JSON.parse(decrypted);
}
