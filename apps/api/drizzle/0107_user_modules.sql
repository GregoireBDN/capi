-- #980, ADR 0013: the modules each user switched on or off. A missing row
-- means the module's default; the users already here get every module on,
-- so nothing disappears at the deploy.
CREATE TABLE "user_modules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"module" text NOT NULL,
	"enabled" boolean NOT NULL,
	CONSTRAINT "user_modules_user_id_module_unique" UNIQUE("user_id","module"),
	CONSTRAINT "user_modules_module_format" CHECK ("user_modules"."module" ~ '^[a-z][a-z-]{0,39}$')
);
--> statement-breakpoint
ALTER TABLE "user_modules" ADD CONSTRAINT "user_modules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- The modules, what each depends on and its default: the same list as
-- `MODULES` in @capi/shared/modules (checked by modules.registry.spec.ts).
-- A new module replaces this function in its own migration.
CREATE FUNCTION module_registry() RETURNS TABLE (module text, depends_on text[], default_on boolean)
  LANGUAGE sql IMMUTABLE AS $$
  VALUES
    ('subscriptions', '{}'::text[], true),
    ('shared-expenses', '{}'::text[], false),
    ('shared-budget', '{shared-expenses}'::text[], false),
    ('envelopes', '{}'::text[], false),
    ('investments', '{}'::text[], false),
    ('crypto', '{}'::text[], false),
    ('documents', '{}'::text[], false),
    ('salary', '{}'::text[], false),
    ('forecast', '{}'::text[], true),
    ('month-close', '{}'::text[], false),
    ('year-review', '{}'::text[], true)
$$;--> statement-breakpoint
-- Everyone already here keeps everything (ADR 0013 § 3); an admin account
-- has no modules (#704).
INSERT INTO "user_modules" ("user_id", "module", "enabled")
  SELECT u.id, r.module, true FROM "users" u CROSS JOIN module_registry() r
   WHERE u.role <> 'admin';--> statement-breakpoint
-- #980, ADR 0013 § 4: a module is a known one, and never on with what it
-- depends on off (a missing row is the module's default). Checked at the
-- end of the transaction, so switching a parent and its children together
-- passes.
CREATE FUNCTION user_modules_follow_dependencies() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  owner uuid := coalesce(NEW.user_id, OLD.user_id);
BEGIN
  IF TG_OP <> 'DELETE' AND NOT EXISTS (
    SELECT 1 FROM module_registry() r WHERE r.module = NEW.module
  ) THEN
    RAISE EXCEPTION 'an unknown module' USING ERRCODE = 'check_violation';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM module_registry() r
      CROSS JOIN LATERAL unnest(r.depends_on) AS d(module)
      JOIN module_registry() p ON p.module = d.module
      LEFT JOIN "user_modules" m ON m.user_id = owner AND m.module = r.module
      LEFT JOIN "user_modules" pm ON pm.user_id = owner AND pm.module = p.module
     WHERE coalesce(m.enabled, r.default_on)
       AND NOT coalesce(pm.enabled, p.default_on)
  ) THEN
    RAISE EXCEPTION 'a module is never on with what it depends on off'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "user_modules_follow_dependencies"
  AFTER INSERT OR UPDATE OR DELETE ON "user_modules"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION user_modules_follow_dependencies();--> statement-breakpoint
CREATE TRIGGER "user_modules_set_updated_at" BEFORE UPDATE ON "user_modules" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "user_modules" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "user_modules" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "user_modules_owner" ON "user_modules" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "user_modules_not_for_admins" AFTER INSERT ON "user_modules" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
