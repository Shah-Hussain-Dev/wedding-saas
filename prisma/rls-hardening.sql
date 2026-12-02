-- ==============================================================================
-- Supabase PostgreSQL Security Hardening (RLS + Least Privilege)
-- ==============================================================================
-- Fixes Supabase Security Advisor critical alerts:
--   1. rls_disabled_in_public
--   2. sensitive_columns_exposed
--
-- Architecture note:
--   This application accesses PostgreSQL exclusively server-side via Prisma
--   using the `postgres` database role (which has BYPASSRLS = true and owns
--   the tables). The Supabase PostgREST Data API (anon / authenticated roles)
--   is NOT used by this app and must have zero access to `public` tables.
-- ==============================================================================

DO $$
DECLARE
  tbl RECORD;
BEGIN
  FOR tbl IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename NOT LIKE '\_prisma\_%' ESCAPE '\'
  LOOP
    -- 1. Enable Row-Level Security on every table in public schema
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl.tablename);

    -- 2. Enforce explicit deny-all policy for Supabase Data API roles (anon, authenticated)
    EXECUTE format('DROP POLICY IF EXISTS "deny_anon_authenticated_access" ON public.%I;', tbl.tablename);
    EXECUTE format(
      'CREATE POLICY "deny_anon_authenticated_access" ON public.%I FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);',
      tbl.tablename
    );

    -- 3. Revoke direct table privileges from anon, authenticated, and PUBLIC
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated, PUBLIC;', tbl.tablename);
  END LOOP;
END
$$;

-- Revoke sequence & routine privileges in public from PostgREST API roles
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated, PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;

-- Prevent future Prisma-pushed tables/sequences from auto-granting access to anon/authenticated
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated, PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated, PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
