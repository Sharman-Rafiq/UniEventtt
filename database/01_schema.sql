-- =====================================================================
-- UniEvent · 01_schema.sql
-- Custom schemas and extensions
--   public    : app-facing tables, listing view and RPC functions
--   audit     : internal activity log (not exposed to the app)
--   analytics : reporting views shown on the Reports and Analytics pages
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SCHEMA IF NOT EXISTS audit;
CREATE SCHEMA IF NOT EXISTS analytics;

COMMENT ON SCHEMA audit     IS 'Internal activity log written by triggers and RPC functions';
COMMENT ON SCHEMA analytics IS 'Read-only reporting views for the Reports and Analytics pages';

GRANT USAGE ON SCHEMA public    TO anon, authenticated;
GRANT USAGE ON SCHEMA analytics TO anon, authenticated;
