CREATE TYPE "public"."database_access_kind" AS ENUM('direct', 'dump', 'deploy', 'backup');--> statement-breakpoint
CREATE TABLE "database_accesses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"kind" "database_access_kind" NOT NULL,
	"role" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "database_accesses_created_at_idx" ON "database_accesses" USING btree ("created_at");--> statement-breakpoint
CREATE TRIGGER "database_accesses_set_updated_at" BEFORE UPDATE ON "database_accesses" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- #743: the role is a Postgres role name (63 bytes at most), never free text.
ALTER TABLE "database_accesses" ADD CONSTRAINT "database_accesses_role_is_a_name"
  CHECK (char_length("role") BETWEEN 1 AND 63);--> statement-breakpoint
-- #743: a line of the access log is never changed.
CREATE FUNCTION database_accesses_stay() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    RAISE EXCEPTION 'a database access line is never changed'
      USING ERRCODE = 'check_violation';
  END
$$;--> statement-breakpoint
CREATE TRIGGER "database_accesses_stay" BEFORE UPDATE ON "database_accesses"
  FOR EACH ROW EXECUTE FUNCTION database_accesses_stay();--> statement-breakpoint
-- #743: the API reads the log and never writes it (ensureAppRole revokes it
-- again on every deploy, after granting every table).
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'capi_app') THEN
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON "database_accesses" FROM capi_app;
  END IF;
END $$;--> statement-breakpoint
-- #743: what a connection is, from its application name. `capi-migrate` is
-- set by migrate.ts, seed.ts and seed-demo.ts; `capi-backup` by the backup
-- job (infra repo). Anyone can set an application name: the off-server log
-- (log_connections) is the reference, this is what users are shown.
CREATE FUNCTION database_access_kind(app_name text) RETURNS database_access_kind
  LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN app_name = 'capi-migrate' THEN 'deploy'
    WHEN app_name = 'capi-backup' THEN 'backup'
    WHEN app_name IN ('pg_dump', 'pg_dumpall') THEN 'dump'
    ELSE 'direct'
  END::database_access_kind
$$;--> statement-breakpoint
-- #743: records the current connection, unless it is the API's. Only where
-- the API signs in as `capi_app` (production, staging, previews): in dev and
-- in the specs the owner role runs the API, so nothing is recorded there.
-- Never the client address, a statement or a value. Keeps 13 months. Runs
-- as the connecting role (no SECURITY DEFINER in this schema): a role that
-- may not write the table is not recorded here, only in log_connections.
CREATE FUNCTION record_database_access() RETURNS void
  LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
  BEGIN
    IF session_user = 'capi_app' THEN
      RETURN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'capi_app' AND rolcanlogin) THEN
      RETURN;
    END IF;
    INSERT INTO database_accesses (kind, role)
      VALUES (database_access_kind(current_setting('application_name', true)), session_user);
    DELETE FROM database_accesses WHERE created_at < now() - interval '13 months';
  END
$$;--> statement-breakpoint
-- #743: the login event trigger (Postgres 17). It never refuses a sign-in:
-- an error only skips the line (log_connections still has it).
CREATE FUNCTION database_access_on_login() RETURNS event_trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    PERFORM record_database_access();
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'database access not recorded (%)', SQLSTATE;
  END
$$;--> statement-breakpoint
DO $$ BEGIN
  IF current_setting('server_version_num')::int >= 170000 THEN
    EXECUTE 'CREATE EVENT TRIGGER database_access_on_login ON login EXECUTE FUNCTION database_access_on_login()';
  ELSE
    RAISE NOTICE 'finances: Postgres < 17, the database access log is not recorded';
  END IF;
END $$;
