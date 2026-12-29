ALTER TYPE "public"."admin_action" ADD VALUE 'open_testers_report';--> statement-breakpoint
ALTER TYPE "public"."admin_action" ADD VALUE 'close_testers_report';--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "reads_testers_since" timestamp with time zone;--> statement-breakpoint
-- One account at most reads what the testers sent (#1701).
CREATE UNIQUE INDEX "users_one_reads_testers" ON "users" USING btree ((true)) WHERE "users"."reads_testers_since" is not null;--> statement-breakpoint
-- The admin reads it on the admin site, never through an assistant.
ALTER TABLE "users" ADD CONSTRAINT "users_admin_reads_testers_there" CHECK ("users"."role" <> 'admin' or "users"."reads_testers_since" is null);