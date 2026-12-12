-- #1053 (the owner, 2026-12-12): one module « Assistant IA » for every AI
-- assistant (Claude, ChatGPT, Gemini), off for a new user. Same list as
-- `MODULES` in @capi/shared/modules (checked by modules.service.spec.ts).
CREATE OR REPLACE FUNCTION module_registry() RETURNS TABLE (module text, depends_on text[], default_on boolean)
  LANGUAGE sql IMMUTABLE AS $$
  VALUES
    ('assistant', '{}'::text[], false),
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
-- Nothing a user sees disappears (ADR 0013 § 3): everyone already here
-- keeps Claude; an admin account has no modules (#704).
INSERT INTO "user_modules" ("user_id", "module", "enabled")
  SELECT u.id, 'assistant', true FROM "users" u
   WHERE u.role <> 'admin'
ON CONFLICT ("user_id", "module") DO NOTHING;
