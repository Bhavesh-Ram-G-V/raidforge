-- Migration: 005_site_management_schema.sql
-- Site Management, SEO, Theme, Contact, CSR, Knowledge Hub, Privacy Policy and Terms tables

CREATE TABLE IF NOT EXISTS site_settings (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      UUID UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
  theme          JSONB NOT NULL DEFAULT '{
    "primaryColor": "#059669",
    "accentColor": "#10b981",
    "mode": "dark",
    "fontFamily": "Inter",
    "borderRadius": "8px",
    "customCss": ""
  }',
  seo_global     JSONB NOT NULL DEFAULT '{
    "siteName": "FlowForge",
    "titleTemplate": "%s | FlowForge",
    "defaultMetaDescription": "Empowering automated workflows and intelligent enterprise productivity.",
    "googleSiteVerification": "",
    "bingVerification": "",
    "googleAnalyticsId": "",
    "canonicalBaseUrl": "https://flowforge.io"
  }',
  seo_pages      JSONB NOT NULL DEFAULT '{
    "home": { "title": "Home - Visual Workflow Automation Platform", "metaDescription": "Build, automate, and scale your enterprise workflows visually.", "index": true, "follow": true },
    "about": { "title": "About Us - FlowForge Mission & Leadership", "metaDescription": "Learn about our mission, vision, leadership team, and company story.", "index": true, "follow": true },
    "services": { "title": "Services & Enterprise Solutions", "metaDescription": "Explore our enterprise workflow automation services and digital transformations.", "index": true, "follow": true },
    "case_studies": { "title": "Case Studies & Customer Impact", "metaDescription": "Read how leading organizations transform business operations with FlowForge.", "index": true, "follow": true },
    "knowledge_hub": { "title": "Knowledge Hub & Engineering Blog", "metaDescription": "Insights, technical guides, and articles on enterprise automation.", "index": true, "follow": true },
    "courses": { "title": "Interactive Learning & Certification Courses", "metaDescription": "Master workflow architecture with our self-paced courses.", "index": true, "follow": true },
    "csr": { "title": "CSR & ESG Sustainability Initiatives", "metaDescription": "Our commitment to environmental sustainability and community empowerment.", "index": true, "follow": true },
    "contact": { "title": "Contact Sales & Technical Support", "metaDescription": "Get in touch with our global support and solution architecture teams.", "index": true, "follow": true }
  }',
  robots_txt     TEXT NOT NULL DEFAULT 'User-agent: *
Allow: /
Disallow: /admin/
Disallow: /super-admin/
Disallow: /api/

Sitemap: https://flowforge.io/sitemap.xml',
  sitemap_xml    TEXT NOT NULL DEFAULT '<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://flowforge.io/</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://flowforge.io/about</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://flowforge.io/services</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://flowforge.io/knowledge-hub</loc>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://flowforge.io/csr</loc>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://flowforge.io/contact</loc>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
</urlset>',
  contact_info   JSONB NOT NULL DEFAULT '{
    "email": "support@flowforge.io",
    "phone": "+1 (800) 555-0199",
    "officeLocations": [
      { "city": "San Francisco", "address": "100 Market St, Suite 400, CA", "isPrimary": true },
      { "city": "London", "address": "25 City Road, EC1Y 1AA, UK", "isPrimary": false }
    ],
    "responseRate": "99%"
  }',
  csr_info       JSONB NOT NULL DEFAULT '{
    "totalProjects": 14,
    "communitiesReached": 25000,
    "co2ReducedTons": 1250,
    "greenJobs": 85,
    "sdgGoals": ["Climate Action", "Quality Education", "Decent Work"]
  }',
  privacy_policy TEXT NOT NULL DEFAULT '## Privacy Policy

Last updated: August 5, 2026

At FlowForge, accessible from https://flowforge.io, one of our main priorities is the privacy of our visitors and users. This Privacy Policy document contains types of information that is collected and recorded by FlowForge and how we use it.

### Information We Collect
- Account registration data (Name, Email Address, Company Name)
- OAuth credentials for visual workflow node integrations (Encrypted at rest using AES-256-GCM)
- System telemetry and execution logs for audit and security debugging

### How We Use Your Information
- Provide, operate, and maintain our enterprise workflow platform
- Improve, personalize, and expand our platform capabilities
- Prevent fraud and enforce workspace security controls',
  terms_of_service TEXT NOT NULL DEFAULT '## Terms of Service

Last updated: August 5, 2026

Welcome to FlowForge! These Terms of Service outline the rules and regulations for the use of FlowForge Website and Services.

### 1. Acceptance of Terms
By accessing or using FlowForge, you agree to be bound by these Terms. If you disagree with any part of the terms, you may not access our services.

### 2. Enterprise Accounts & Workspaces
- Tenants are responsible for maintaining account security and API tokens.
- Unlawful workflow execution or denial-of-service triggers are strictly prohibited.',
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ensure privacy_policy and terms_of_service columns exist if table already created
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS privacy_policy TEXT DEFAULT '';
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS terms_of_service TEXT DEFAULT '';

-- Default row for Super Admin / Global default
INSERT INTO site_settings (tenant_id)
VALUES ('00000000-0000-0000-0000-000000000001')
ON CONFLICT (tenant_id) DO NOTHING;

-- Knowledge Hub articles table
CREATE TABLE IF NOT EXISTS knowledge_articles (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    UUID REFERENCES tenants(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  slug         TEXT NOT NULL,
  category     TEXT NOT NULL DEFAULT 'Technology',
  author       TEXT NOT NULL DEFAULT 'Admin User',
  status       TEXT NOT NULL DEFAULT 'Published',
  views        INT NOT NULL DEFAULT 0,
  content      TEXT DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_articles_tenant ON knowledge_articles(tenant_id, created_at DESC);
