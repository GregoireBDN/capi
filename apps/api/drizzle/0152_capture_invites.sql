-- #1866 the invitation to « Saisie automatique », which comes by itself on an
-- iPhone. capture_invites: how far it went with each user, a new private
-- table (ADR 0009), nothing of a payment in it. stopped_invites: what the
-- admin switched off, the instance's own, no row while it is on. No existing
-- row changes.
CREATE TABLE "capture_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"times_shown" smallint NOT NULL,
	"last_shown_on" date NOT NULL,
	"done_at" timestamp with time zone,
	-- One invitation per user, shown twice at most.
	CONSTRAINT "capture_invites_one_per_user" UNIQUE("user_id"),
	CONSTRAINT "capture_invites_not_insisting" CHECK ("capture_invites"."times_shown" between 1 and 2)
);
--> statement-breakpoint
CREATE TABLE "stopped_invites" (
	"kind" text PRIMARY KEY NOT NULL,
	"stopped_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stopped_invites_kind_known" CHECK ("stopped_invites"."kind" in ('capture'))
);
--> statement-breakpoint
ALTER TABLE "capture_invites" ADD CONSTRAINT "capture_invites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE TRIGGER "capture_invites_set_updated_at" BEFORE UPDATE ON "capture_invites" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "capture_invites" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "capture_invites" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "capture_invites_owner" ON "capture_invites" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "capture_invites_not_for_admins" AFTER INSERT ON "capture_invites" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
