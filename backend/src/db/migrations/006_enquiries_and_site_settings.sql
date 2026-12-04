-- Migration: 006_enquiries_and_site_settings.sql
-- Create enquiries table and add missing JSONB columns to site_settings

CREATE TABLE IF NOT EXISTS enquiries (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT,
  email      TEXT NOT NULL,
  subject    TEXT,
  message    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'unread',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS home_hero JSONB DEFAULT '{
  "heroBadge": "🚀 Next-Generation Enterprise Workflow Automation",
  "heroTitle": "Visual Workflow Engine & AI Autonomous Agents for Modern Teams",
  "heroSub": "FlowForge empowers businesses to design, automate, and orchestrate complex cross-platform workflows, Google AI agents, and enterprise webhooks visually without boilerplate code.",
  "ctaPrimary": "Get Started Free →",
  "ctaSecondary": "Explore Solutions",
  "stats": { "workflowsExec": "10M+", "uptimeSla": "99.99%", "nodePlugins": "50+" }
}';

ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS about_us JSONB DEFAULT '{
  "title": "About FlowForge",
  "subtitle": "Pioneering autonomous workflow orchestration and AI agent automation.",
  "story": "Founded in 2024, FlowForge helps enterprise teams automate complex operational workflows with visual drag-and-drop node logic, seamless API integrations, and secure team collaboration.",
  "mission": "To democratize enterprise automation and empower modern teams to build robust workflow pipelines effortlessly.",
  "stats": { "customers": "500+", "workflowsRun": "100M+", "countries": "40+" }
}';

ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS services_info JSONB DEFAULT '{
  "title": "Enterprise Services & Solutions",
  "subtitle": "Comprehensive automation solutions engineered for security, speed, and reliability.",
  "services": [
    { "id": "1", "title": "Visual Workflow Automation", "description": "Drag-and-drop canvas for interconnecting REST APIs, webhooks, and SaaS platforms." },
    { "id": "2", "title": "AI Autonomous Agents", "description": "Integrate Google Antigravity & LLM logic directly into business process pipelines." },
    { "id": "3", "title": "Multi-Tenant Enterprise Security", "description": "Role-based access control, SSO, AES-256 encrypted credential storage, and audit logs." }
  ]
}';

ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS case_studies JSONB DEFAULT '{
  "title": "Customer Success & Case Studies",
  "subtitle": "See how industry leaders scale operations with FlowForge.",
  "studies": [
    { "id": "1", "company": "FinTech Global", "title": "Automating Payment Verification across 100k Daily Transactions", "impact": "94% reduction in processing latency" },
    { "id": "2", "company": "CloudHealth Inc", "title": "Streamlining Patient Onboarding & HIPAA Audit Workflows", "impact": "Saved 1,200+ manual engineering hours/mo" }
  ]
}';

ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS courses_info JSONB DEFAULT '{
  "title": "FlowForge Academy & Certifications",
  "subtitle": "Master enterprise workflow architecture and custom node development.",
  "courses": [
    { "id": "1", "title": "Workflow Foundations 101", "level": "Beginner", "duration": "2 hours" },
    { "id": "2", "title": "Custom Node Development & Integration", "level": "Advanced", "duration": "4 hours" }
  ]
}';
