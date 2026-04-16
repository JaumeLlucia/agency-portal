-- ============================================================
-- SQL for n8n Workflow Architecture (WF-01 to WF-14)
-- Run this in Supabase SQL Editor
-- ============================================================

-- 1. Content version history (used by WF-11 Revision Handler)
-- RUN THIS
CREATE TABLE IF NOT EXISTS content_versions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id         uuid REFERENCES content_items(id) ON DELETE CASCADE,
  version_number  integer DEFAULT 1,
  caption         text,
  image_url       text,
  hashtags        text[],
  image_prompt    text,
  version_note    text,
  created_at      timestamptz DEFAULT now()
);
ALTER TABLE content_versions DISABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS content_versions_item_id_idx ON content_versions(item_id);

-- 2. Analytics columns on content_items (used by WF-14 Post-Publication Analytics)
-- RUN THIS
ALTER TABLE content_items ADD COLUMN IF NOT EXISTS reach          integer DEFAULT 0;
ALTER TABLE content_items ADD COLUMN IF NOT EXISTS impressions    integer DEFAULT 0;
ALTER TABLE content_items ADD COLUMN IF NOT EXISTS likes          integer DEFAULT 0;
ALTER TABLE content_items ADD COLUMN IF NOT EXISTS engagement_rate numeric(6,4) DEFAULT 0;
ALTER TABLE content_items ADD COLUMN IF NOT EXISTS platform_post_id text;
ALTER TABLE content_items ADD COLUMN IF NOT EXISTS approval_notes text;

-- 3. Approval / rejection timestamps on content_calendars (used by WF-02)
-- RUN THIS
ALTER TABLE content_calendars ADD COLUMN IF NOT EXISTS approved_at  timestamptz;
ALTER TABLE content_calendars ADD COLUMN IF NOT EXISTS rejected_at  timestamptz;
ALTER TABLE content_calendars ADD COLUMN IF NOT EXISTS feedback      text;
ALTER TABLE content_calendars ADD COLUMN IF NOT EXISTS themes        text[];
ALTER TABLE content_calendars ADD COLUMN IF NOT EXISTS generated_at  timestamptz;

-- 4. Ensure operator_notifications has client_id column
-- RUN THIS
ALTER TABLE operator_notifications ADD COLUMN IF NOT EXISTS client_id uuid;
ALTER TABLE operator_notifications DISABLE ROW LEVEL SECURITY;

-- ============================================================
-- n8n Environment Variables to configure in n8n Settings → Variables
-- ============================================================
-- APP_URL           = https://agency-portal-chi.vercel.app
-- WEBHOOK_SECRET    = (same value as Vercel WEBHOOK_SECRET env var)
-- ANTHROPIC_API_KEY = (Anthropic API key)
-- RESEND_API_KEY    = (Resend API key for email digests)
-- OPERATOR_EMAIL    = jaumellucia1@gmail.com (email for review digests)
-- INSTAGRAM_ACCESS_TOKEN = (Instagram Graph API token — needed for WF-14)
