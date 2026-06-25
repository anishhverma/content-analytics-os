-- Extensions required by the application.
-- Mirrors what Supabase has enabled by default in production.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";       -- gen_random_uuid(), pgp_sym_encrypt for refresh tokens
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";      -- uuid generation helpers
CREATE EXTENSION IF NOT EXISTS "pg_trgm";        -- trigram indexes for fuzzy search (titles, tags)
CREATE EXTENSION IF NOT EXISTS "btree_gin";      -- composite GIN indexes
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements"; -- query performance analysis

-- Application-specific roles (mirrors Supabase model).
-- The 'anon' and 'authenticated' roles exist by default in Supabase;
-- we create them locally so RLS policies have the same shape.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
  END IF;
END$$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
