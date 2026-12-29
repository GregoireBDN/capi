ALTER TYPE "public"."admin_action" ADD VALUE 'add_tester';--> statement-breakpoint
ALTER TYPE "public"."admin_action" ADD VALUE 'remove_tester';--> statement-breakpoint
-- #1523, the testers' counters: who tested Capi, for how long and what stopped
-- them. Every name comes from a closed list checked here, so no amount, label,
-- file or typed text can be written; no row says at what time.
CREATE TABLE "usage_blocks" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"block" text NOT NULL,
	"screen" text NOT NULL,
	"cause" text NOT NULL,
	"times" integer NOT NULL,
	CONSTRAINT "usage_blocks_user_id_day_block_screen_cause_pk" PRIMARY KEY("user_id","day","block","screen","cause"),
	CONSTRAINT "usage_blocks_screen_known" CHECK ("usage_blocks"."screen" in ('home', 'operations', 'statements', 'budget', 'subscriptions', 'wealth', 'envelopes', 'owed', 'reviews', 'forecast', 'flow', 'salary', 'documents', 'todo', 'assistants', 'settings', 'welcome', 'sign_in')),
	CONSTRAINT "usage_blocks_cause_of_block" CHECK (("usage_blocks"."block", "usage_blocks"."cause") in (('statement_refused', 'format_unknown'), ('statement_refused', 'pdf_unknown'), ('statement_refused', 'pdf_scanned'), ('statement_refused', 'file_locked'), ('statement_refused', 'file_too_big'), ('statement_refused', 'file_unreadable'), ('welcome_left', 'at_ways'), ('welcome_left', 'at_guide'), ('welcome_left', 'at_bank'), ('welcome_left', 'at_reading'), ('welcome_left', 'at_accounts'), ('welcome_left', 'at_balance'), ('welcome_left', 'at_month'), ('welcome_left', 'at_needs'), ('welcome_left', 'at_code'), ('sign_in_failed', 'password_wrong'), ('sign_in_failed', 'second_step_wrong'), ('page_failed', 'server_error'), ('page_failed', 'too_many_tries'), ('page_failed', 'no_answer'), ('action_failed', 'server_error'), ('action_failed', 'too_many_tries'), ('action_failed', 'no_answer'), ('action_failed', 'refused'))),
	CONSTRAINT "usage_blocks_times_positive" CHECK ("usage_blocks"."times" > 0)
);
--> statement-breakpoint
-- How many testers opened a page or did a gesture in a week: never who.
CREATE TABLE "usage_counts" (
	"week" date NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"platform" text NOT NULL,
	"people" integer NOT NULL,
	CONSTRAINT "usage_counts_week_kind_name_platform_pk" PRIMARY KEY("week","kind","name","platform"),
	CONSTRAINT "usage_counts_week_monday" CHECK (extract(isodow from "usage_counts"."week") = 1),
	CONSTRAINT "usage_counts_platform_known" CHECK ("usage_counts"."platform" in ('app', 'web_phone', 'web_computer')),
	CONSTRAINT "usage_counts_name_known" CHECK (("usage_counts"."kind" = 'screen' and "usage_counts"."name" in ('home', 'operations', 'statements', 'budget', 'subscriptions', 'wealth', 'envelopes', 'owed', 'reviews', 'forecast', 'flow', 'salary', 'documents', 'todo', 'assistants', 'settings', 'welcome', 'sign_in')) or ("usage_counts"."kind" = 'gesture' and "usage_counts"."name" in ('statement_added', 'bank_linked', 'account_added', 'operation_changed', 'expense_noted', 'budget_set', 'subscription_followed', 'expense_shared', 'envelope_made', 'document_filed', 'month_closed'))),
	CONSTRAINT "usage_counts_people_positive" CHECK ("usage_counts"."people" > 0)
);
--> statement-breakpoint
CREATE TABLE "usage_days" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"platform" text NOT NULL,
	"seconds" integer NOT NULL,
	CONSTRAINT "usage_days_user_id_day_platform_pk" PRIMARY KEY("user_id","day","platform"),
	CONSTRAINT "usage_days_platform_known" CHECK ("usage_days"."platform" in ('app', 'web_phone', 'web_computer')),
	CONSTRAINT "usage_days_seconds_in_a_day" CHECK ("usage_days"."seconds" between 0 and 86400)
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "tester_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "usage_refused_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "usage_blocks" ADD CONSTRAINT "usage_blocks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_days" ADD CONSTRAINT "usage_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- The admin reads the counters, and is never counted.
ALTER TABLE "users" ADD CONSTRAINT "users_admin_not_tester" CHECK ("users"."role" <> 'admin' or ("users"."tester_since" is null and "users"."usage_refused_at" is null));--> statement-breakpoint
-- Only a tester who has not refused is counted. The share lock on their row
-- makes a refusal wait for the count being written, so none is left behind.
CREATE FUNCTION usage_testers_only() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    PERFORM 1 FROM users
      WHERE id = NEW.user_id
        AND tester_since IS NOT NULL
        AND usage_refused_at IS NULL
      FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'only a tester who has not refused is counted'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END;
$$;--> statement-breakpoint
CREATE TRIGGER "usage_days_testers_only" BEFORE INSERT OR UPDATE OF "user_id" ON "usage_days"
  FOR EACH ROW EXECUTE FUNCTION usage_testers_only();--> statement-breakpoint
CREATE TRIGGER "usage_blocks_testers_only" BEFORE INSERT OR UPDATE OF "user_id" ON "usage_blocks"
  FOR EACH ROW EXECUTE FUNCTION usage_testers_only();--> statement-breakpoint
-- A tester who refuses, or whom the admin takes off the testers, leaves
-- nothing behind.
CREATE FUNCTION users_usage_forgotten() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    DELETE FROM usage_days WHERE user_id = NEW.id;
    DELETE FROM usage_blocks WHERE user_id = NEW.id;
    RETURN NULL;
  END;
$$;--> statement-breakpoint
CREATE TRIGGER "users_usage_forgotten" AFTER UPDATE OF "tester_since", "usage_refused_at" ON "users"
  FOR EACH ROW WHEN (NEW."tester_since" IS NULL OR NEW."usage_refused_at" IS NOT NULL)
  EXECUTE FUNCTION users_usage_forgotten();
