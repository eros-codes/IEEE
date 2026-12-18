-- ============================================================================
-- IEEE Tabriz — database hardening (PostgreSQL 14+)
--
-- Two roles instead of one all-powerful login:
--   ieee_owner : owns the schema; used ONLY to run migrations (npm run db:migrate)
--   ieee_app   : what the running API uses — read/write rows, nothing else
--                (no DDL, no superuser, can't change audit/security logs or cast votes twice)
--
-- Run as the postgres superuser before the first migration (it creates the roles) and again after every migration
-- (it grants the app its rights on new tables):
--   psql -U postgres -v db=ieee_site -v owner_pw="<long random>" -v app_pw="<long random>" -f db-hardening.sql
-- Re-running is safe (it also re-applies grants to tables added by later migrations).
-- Then in backend/.env:   DATABASE_URL=postgresql://ieee_app:<app_pw>@localhost:5432/ieee_site
-- and for migrations:     DATABASE_URL=postgresql://ieee_owner:<owner_pw>@localhost:5432/ieee_site npm run db:migrate -w backend
-- ============================================================================
\set ON_ERROR_STOP on

-- passwords are stored as SCRAM-SHA-256 (not md5)
SET password_encryption = 'scram-sha-256';

SELECT format('CREATE ROLE ieee_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', :'owner_pw')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ieee_owner') \gexec
SELECT format('CREATE ROLE ieee_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 60 PASSWORD %L', :'app_pw')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ieee_app') \gexec
SELECT format('ALTER ROLE ieee_owner PASSWORD %L', :'owner_pw') \gexec
SELECT format('ALTER ROLE ieee_app PASSWORD %L', :'app_pw') \gexec

-- runaway queries and forgotten transactions can't hold the database
ALTER ROLE ieee_app SET statement_timeout = '30s';
ALTER ROLE ieee_app SET idle_in_transaction_session_timeout = '60s';
ALTER ROLE ieee_app SET lock_timeout = '10s';

-- nobody but these two may connect
ALTER DATABASE :"db" OWNER TO ieee_owner;
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO ieee_app;
GRANT CONNECT, CREATE, TEMPORARY ON DATABASE :"db" TO ieee_owner;

\connect :"db"
SET password_encryption = 'scram-sha-256';

-- the schema: owner creates, app only uses
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO ieee_owner;
GRANT USAGE ON SCHEMA public TO ieee_app;

-- everything the migrations created (as postgres) now belongs to the owner
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT format('ALTER TABLE public.%I OWNER TO ieee_owner', tablename) AS q FROM pg_tables WHERE schemaname = 'public' LOOP EXECUTE r.q; END LOOP;
  FOR r IN SELECT format('ALTER SEQUENCE public.%I OWNER TO ieee_owner', c.relname) AS q
             FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relkind = 'S'
              AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype IN ('a', 'i')) LOOP EXECUTE r.q; END LOOP;
  FOR r IN SELECT format('ALTER VIEW public.%I OWNER TO ieee_owner', viewname) AS q FROM pg_views WHERE schemaname = 'public' LOOP EXECUTE r.q; END LOOP;
  FOR r IN SELECT format('ALTER FUNCTION %s OWNER TO ieee_owner', p.oid::regprocedure) AS q FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' LOOP EXECUTE r.q; END LOOP;
END $$;

-- the app: rows only
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, ieee_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ieee_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO ieee_app; -- UPDATE: certificate_code_seq moves past imported paper codes
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ieee_app;

-- logs are append-only for the app: a hacked API can't wipe its tracks; a cast ballot can't be changed or removed;
-- migration bookkeeping is the owner's business. (Checked one by one: on an empty database, before the first
-- migration, the tables don't exist yet and this file runs again after the migrations.)
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['audit_logs', 'security_events', 'election_votes'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON public.%I FROM ieee_app', t); END IF;
  END LOOP;
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN EXECUTE 'REVOKE ALL ON public._prisma_migrations FROM ieee_app'; END IF;
END $$;

-- tables / sequences added by future migrations (run as ieee_owner) get the same rights
ALTER DEFAULT PRIVILEGES FOR ROLE ieee_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ieee_app;
ALTER DEFAULT PRIVILEGES FOR ROLE ieee_owner IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO ieee_app;
ALTER DEFAULT PRIVILEGES FOR ROLE ieee_owner IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO ieee_app;

-- quick self-check (prints the app's rights on the sensitive tables)
SELECT table_name, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS app_privileges
  FROM information_schema.role_table_grants
 WHERE grantee = 'ieee_app' AND table_name IN ('audit_logs', 'security_events', 'election_votes', 'users')
 GROUP BY table_name ORDER BY table_name;
