-- When the admin site first served the admin account (#1764): Capi refuses the
-- account from then on. Null on every row: nothing changes with this migration.
ALTER TABLE "users" ADD COLUMN "admin_site_opened_at" timestamp with time zone;--> statement-breakpoint
-- An admin account only.
ALTER TABLE "users" ADD CONSTRAINT "users_admin_site_admins_only" CHECK ("users"."role" = 'admin' or "users"."admin_site_opened_at" is null);
