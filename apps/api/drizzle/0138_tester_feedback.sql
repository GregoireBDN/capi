-- #1685, what testers send about Capi: a picture of the page and a few words,
-- both encrypted with the server's keys. A new private table: no existing rows.
CREATE TABLE "tester_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"kind" text NOT NULL,
	"text" text,
	"picture" text,
	"screen" text,
	"platform" text NOT NULL,
	"app_version" text,
	"device" text,
	"state" text DEFAULT 'new' NOT NULL,
	"settled_at" timestamp with time zone,
	CONSTRAINT "tester_feedback_kind_known" CHECK ("tester_feedback"."kind" in ('bug', 'lost', 'idea')),
	CONSTRAINT "tester_feedback_state_known" CHECK ("tester_feedback"."state" in ('new', 'todo', 'done')),
	CONSTRAINT "tester_feedback_screen_known" CHECK ("tester_feedback"."screen" in ('home', 'operations', 'statements', 'budget', 'subscriptions', 'wealth', 'envelopes', 'owed', 'reviews', 'forecast', 'flow', 'salary', 'documents', 'todo', 'assistants', 'settings', 'welcome', 'sign_in')),
	CONSTRAINT "tester_feedback_platform_known" CHECK ("tester_feedback"."platform" in ('app', 'web_phone', 'web_computer')),
	CONSTRAINT "tester_feedback_says_something" CHECK ("tester_feedback"."text" is not null or "tester_feedback"."picture" is not null),
	CONSTRAINT "tester_feedback_text_encrypted" CHECK ("tester_feedback"."text" like 'enc:v1:%'),
	CONSTRAINT "tester_feedback_picture_encrypted" CHECK ("tester_feedback"."picture" like 'enc:v1:%'),
	CONSTRAINT "tester_feedback_picture_size" CHECK (char_length("tester_feedback"."picture") <= 750000),
	CONSTRAINT "tester_feedback_app_version_short" CHECK (char_length("tester_feedback"."app_version") between 1 and 40),
	CONSTRAINT "tester_feedback_device_short" CHECK (char_length("tester_feedback"."device") between 1 and 60),
	CONSTRAINT "tester_feedback_settled_when_done" CHECK (("tester_feedback"."state" = 'done') = ("tester_feedback"."settled_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "tester_feedback" ADD CONSTRAINT "tester_feedback_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tester_feedback_user_id_idx" ON "tester_feedback" USING btree ("user_id");--> statement-breakpoint
CREATE TRIGGER "tester_feedback_set_updated_at" BEFORE UPDATE ON "tester_feedback" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Only a tester sends one. The share lock on their row makes the admin taking
-- them off the testers wait for the one being written.
CREATE FUNCTION tester_feedback_testers_only() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    PERFORM 1 FROM users
      WHERE id = NEW.user_id AND tester_since IS NOT NULL
      FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'only a tester sends a feedback'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
$$;--> statement-breakpoint
CREATE TRIGGER "tester_feedback_testers_only" BEFORE INSERT OR UPDATE OF "user_id" ON "tester_feedback"
  FOR EACH ROW EXECUTE FUNCTION tester_feedback_testers_only();--> statement-breakpoint
-- A private row (ADR 0009): each tester reads and writes only their own.
ALTER TABLE "tester_feedback" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tester_feedback" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tester_feedback_owner" ON "tester_feedback" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
-- They are sent to the admin: an admin account reads, settles and deletes
-- them. It never writes one (the two insert triggers).
CREATE POLICY "tester_feedback_admin" ON "tester_feedback"
  USING (EXISTS (SELECT 1 FROM users WHERE id = (SELECT app_user_id()) AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM users WHERE id = (SELECT app_user_id()) AND role = 'admin'));--> statement-breakpoint
CREATE TRIGGER "tester_feedback_not_for_admins" AFTER INSERT ON "tester_feedback" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
