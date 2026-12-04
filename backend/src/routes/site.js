import { Router } from "express";
import { query } from "../db/index.js";
import { requireAuth, requireSuperAdmin } from "../middleware/auth.js";
import { sendEnquiryEmail } from "./platform-auth.js";

const router = Router();
const SUPER_ADMIN_TENANT = "00000000-0000-0000-0000-000000000001";

// ─── Public Endpoints: sitemap.xml, robots.txt, Theme ────────────────────────

router.get("/sitemap.xml", async (req, res) => {
  try {
    const result = await query("SELECT sitemap_xml FROM site_settings ORDER BY updated_at DESC LIMIT 1");
    const sitemap = result.rows[0]?.sitemap_xml || `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://flowforge.io/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>
</urlset>`;
    res.setHeader("Content-Type", "application/xml");
    res.send(sitemap);
  } catch (err) {
    res.status(500).send("Error generating sitemap.xml");
  }
});

router.get("/robots.txt", async (req, res) => {
  try {
    const result = await query("SELECT robots_txt FROM site_settings ORDER BY updated_at DESC LIMIT 1");
    const robots = result.rows[0]?.robots_txt || "User-agent: *\nAllow: /\nDisallow: /admin/\nSitemap: https://flowforge.io/sitemap.xml";
    res.setHeader("Content-Type", "text/plain");
    res.send(robots);
  } catch (err) {
    res.status(500).send("Error generating robots.txt");
  }
});

router.get("/api/site/theme", async (req, res) => {
  try {
    const result = await query("SELECT theme FROM site_settings ORDER BY updated_at DESC LIMIT 1");
    res.json(result.rows[0]?.theme || { primaryColor: "#059669", accentColor: "#10b981", mode: "dark" });
  } catch (err) {
    res.json({ primaryColor: "#059669", accentColor: "#10b981", mode: "dark" });
  }
});

router.get("/api/site/public", async (req, res) => {
  try {
    const settingsRes = await query("SELECT * FROM site_settings ORDER BY updated_at DESC LIMIT 1");
    const articlesRes = await query("SELECT * FROM knowledge_articles WHERE status = 'Published' ORDER BY created_at DESC LIMIT 20");
    res.json({
      settings: settingsRes.rows[0] || {},
      articles: articlesRes.rows || [],
    });
  } catch (err) {
    console.error("Fetch public site data error:", err.message);
    res.status(500).json({ error: "Failed to fetch public site data" });
  }
});

// ─── Protected Super Admin Site Settings API ─────────────────────────────────

async function getOrCreateSiteSettings(tenantId) {
  const tid = tenantId || SUPER_ADMIN_TENANT;
  let res = await query("SELECT * FROM site_settings WHERE tenant_id = $1 LIMIT 1", [tid]);
  if (!res.rows.length) {
    await query(
      "INSERT INTO site_settings (tenant_id) VALUES ($1) ON CONFLICT (tenant_id) DO NOTHING",
      [tid]
    );
    res = await query("SELECT * FROM site_settings WHERE tenant_id = $1 LIMIT 1", [tid]);
  }
  return res.rows[0];
}

router.get("/api/admin/site-settings", requireAuth, async (req, res) => {
  try {
    const settings = await getOrCreateSiteSettings(req.user.tenantId);
    res.json(settings);
  } catch (err) {
    console.error("Get site settings error:", err.message);
    res.status(500).json({ error: "Failed to fetch site settings" });
  }
});

router.patch("/api/admin/site-settings", requireAuth, requireSuperAdmin, async (req, res) => {
  try {
    const tid = req.user.tenantId || SUPER_ADMIN_TENANT;
    const {
      theme, seo_global, seo_pages, robots_txt, sitemap_xml, contact_info, csr_info,
      privacy_policy, terms_of_service, home_hero, about_us, services_info, case_studies, courses_info
    } = req.body;

    await getOrCreateSiteSettings(tid);

    const updates = [];
    const params = [tid];

    if (theme !== undefined) {
      params.push(JSON.stringify(theme));
      updates.push(`theme = $${params.length}`);
    }
    if (seo_global !== undefined) {
      params.push(JSON.stringify(seo_global));
      updates.push(`seo_global = $${params.length}`);
    }
    if (seo_pages !== undefined) {
      params.push(JSON.stringify(seo_pages));
      updates.push(`seo_pages = $${params.length}`);
    }
    if (robots_txt !== undefined) {
      params.push(robots_txt);
      updates.push(`robots_txt = $${params.length}`);
    }
    if (sitemap_xml !== undefined) {
      params.push(sitemap_xml);
      updates.push(`sitemap_xml = $${params.length}`);
    }
    if (contact_info !== undefined) {
      params.push(JSON.stringify(contact_info));
      updates.push(`contact_info = $${params.length}`);
    }
    if (csr_info !== undefined) {
      params.push(JSON.stringify(csr_info));
      updates.push(`csr_info = $${params.length}`);
    }
    if (privacy_policy !== undefined) {
      params.push(privacy_policy);
      updates.push(`privacy_policy = $${params.length}`);
    }
    if (terms_of_service !== undefined) {
      params.push(terms_of_service);
      updates.push(`terms_of_service = $${params.length}`);
    }
    if (home_hero !== undefined) {
      params.push(JSON.stringify(home_hero));
      updates.push(`home_hero = $${params.length}`);
    }
    if (about_us !== undefined) {
      params.push(JSON.stringify(about_us));
      updates.push(`about_us = $${params.length}`);
    }
    if (services_info !== undefined) {
      params.push(JSON.stringify(services_info));
      updates.push(`services_info = $${params.length}`);
    }
    if (case_studies !== undefined) {
      params.push(JSON.stringify(case_studies));
      updates.push(`case_studies = $${params.length}`);
    }
    if (courses_info !== undefined) {
      params.push(JSON.stringify(courses_info));
      updates.push(`courses_info = $${params.length}`);
    }

    if (updates.length > 0) {
      updates.push("updated_at = now()");
      const sql = `UPDATE site_settings SET ${updates.join(", ")} WHERE tenant_id = $1 RETURNING *`;
      const updated = await query(sql, params);
      return res.json(updated.rows[0]);
    }

    const current = await getOrCreateSiteSettings(tid);
    res.json(current);
  } catch (err) {
    console.error("Update site settings error:", err.message);
    res.status(500).json({ error: "Failed to update site settings" });
  }
});

// ─── Enquiries API ────────────────────────────────────────────────────────────

router.post("/api/site/enquiry", async (req, res) => {
  try {
    const { name, email, subject, message } = req.body;
    if (!email || !message) {
      return res.status(400).json({ error: "Email and message are required." });
    }

    const inserted = await query(
      `INSERT INTO enquiries (name, email, subject, message, status)
       VALUES ($1, $2, $3, $4, 'unread')
       RETURNING *`,
      [name?.trim() || "Anonymous Visitor", email.trim(), subject?.trim() || "General Enquiry", message.trim()]
    );

    // Fetch Super Admin email to send notification
    let superAdminEmail = "support@flowforge.io";
    try {
      const saRes = await query("SELECT email FROM super_admins WHERE is_active = true ORDER BY created_at ASC LIMIT 1");
      if (saRes.rows.length && saRes.rows[0].email) {
        superAdminEmail = saRes.rows[0].email;
      }
    } catch { /* ignore fallback */ }

    // Dispatch email notification to super admin asynchronously
    sendEnquiryEmail(superAdminEmail, { name, email, subject, message }).catch(err => {
      console.error("Enquiry notification error:", err.message);
    });

    res.json({ success: true, message: "Enquiry submitted successfully!", enquiry: inserted.rows[0] });
  } catch (err) {
    console.error("Post enquiry error:", err.message);
    res.status(500).json({ error: "Failed to process enquiry" });
  }
});

router.get("/api/admin/enquiries", requireAuth, async (req, res) => {
  try {
    const result = await query("SELECT * FROM enquiries ORDER BY created_at DESC");
    res.json(result.rows);
  } catch (err) {
    console.error("Fetch enquiries error:", err.message);
    res.status(500).json({ error: "Failed to fetch enquiries" });
  }
});

router.patch("/api/admin/enquiries/:id", requireAuth, async (req, res) => {
  try {
    const { status } = req.body;
    const result = await query(
      "UPDATE enquiries SET status = $1 WHERE id = $2 RETURNING *",
      [status || "read", req.params.id]
    );
    res.json(result.rows[0] || {});
  } catch (err) {
    console.error("Update enquiry error:", err.message);
    res.status(500).json({ error: "Failed to update enquiry status" });
  }
});

router.delete("/api/admin/enquiries/:id", requireAuth, async (req, res) => {
  try {
    await query("DELETE FROM enquiries WHERE id = $1", [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error("Delete enquiry error:", err.message);
    res.status(500).json({ error: "Failed to delete enquiry" });
  }
});

// ─── Knowledge Hub Articles CRUD ─────────────────────────────────────────────

router.get("/api/admin/articles", requireAuth, async (req, res) => {
  try {
    const tid = req.user.tenantId || SUPER_ADMIN_TENANT;
    const result = await query(
      "SELECT * FROM knowledge_articles WHERE tenant_id = $1 OR tenant_id = $2 ORDER BY created_at DESC",
      [tid, SUPER_ADMIN_TENANT]
    );
    res.json(result.rows);
  } catch (err) {
    console.error("Fetch articles error:", err.message);
    res.status(500).json({ error: "Failed to fetch articles" });
  }
});

router.post("/api/admin/articles", requireAuth, async (req, res) => {
  try {
    const tid = req.user.tenantId || SUPER_ADMIN_TENANT;
    const { title, category, author, status, content } = req.body;

    if (!title?.trim()) return res.status(400).json({ error: "Title is required" });

    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

    const inserted = await query(
      `INSERT INTO knowledge_articles (tenant_id, title, slug, category, author, status, views, content)
       VALUES ($1, $2, $3, $4, $5, $6, 0, $7)
       RETURNING *`,
      [tid, title.trim(), slug, category || "Technology", author || req.user.name || "Admin User", status || "Published", content || ""]
    );

    res.json(inserted.rows[0]);
  } catch (err) {
    console.error("Create article error:", err.message);
    res.status(500).json({ error: "Failed to create article" });
  }
});

router.delete("/api/admin/articles/:id", requireAuth, async (req, res) => {
  try {
    const tid = req.user.tenantId || SUPER_ADMIN_TENANT;
    await query("DELETE FROM knowledge_articles WHERE id = $1 AND (tenant_id = $2 OR tenant_id = $3)", [req.params.id, tid, SUPER_ADMIN_TENANT]);
    res.json({ success: true });
  } catch (err) {
    console.error("Delete article error:", err.message);
    res.status(500).json({ error: "Failed to delete article" });
  }
});

export default router;
