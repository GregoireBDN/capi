-- #981 (the owner, 2026-12-11): PEA, assurance vie and compte-titres become
-- modules of their own under Placements, and Crypto moves under it too
-- (ADR 0013 § 4). Same list as `MODULES` in @capi/shared/modules (checked
-- by modules.service.spec.ts).
CREATE OR REPLACE FUNCTION module_registry() RETURNS TABLE (module text, depends_on text[], default_on boolean)
  LANGUAGE sql IMMUTABLE AS $$
  VALUES
    ('subscriptions', '{}'::text[], true),
    ('shared-expenses', '{}'::text[], false),
    ('shared-budget', '{shared-expenses}'::text[], false),
    ('envelopes', '{}'::text[], false),
    ('investments', '{}'::text[], false),
    ('pea', '{investments}'::text[], false),
    ('life-insurance', '{investments}'::text[], false),
    ('securities', '{investments}'::text[], false),
    ('crypto', '{investments}'::text[], false),
    ('documents', '{}'::text[], false),
    ('salary', '{}'::text[], false),
    ('forecast', '{}'::text[], true),
    ('month-close', '{}'::text[], false),
    ('year-review', '{}'::text[], true)
$$;--> statement-breakpoint
-- Nothing a user sees disappears (ADR 0013 § 3): Crypto on keeps
-- Placements on, then whoever has Placements on gets its three kinds on.
INSERT INTO "user_modules" ("user_id", "module", "enabled")
  SELECT c.user_id, 'investments', true
    FROM "user_modules" c
   WHERE c.module = 'crypto' AND c.enabled
ON CONFLICT ("user_id", "module") DO UPDATE SET "enabled" = true;--> statement-breakpoint
INSERT INTO "user_modules" ("user_id", "module", "enabled")
  SELECT i.user_id, k.module, true
    FROM "user_modules" i
   CROSS JOIN (VALUES ('pea'), ('life-insurance'), ('securities')) AS k(module)
   WHERE i.module = 'investments' AND i.enabled
ON CONFLICT ("user_id", "module") DO NOTHING;
