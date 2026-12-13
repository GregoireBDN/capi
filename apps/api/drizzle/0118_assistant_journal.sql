-- #1058: the journal of what the assistants wrote. New table, new empty
-- types, and a key (id, user_id) on the tokens and connected apps it points
-- at: no existing row changes.
--> statement-breakpoint
CREATE TYPE "public"."assistant_action_subject" AS ENUM('transactions', 'rules', 'subscriptions', 'accounts', 'envelopes', 'imports', 'months', 'budgets', 'owed', 'payslips', 'documents', 'savings');--> statement-breakpoint
CREATE TYPE "public"."assistant_action_verb" AS ENUM('added', 'changed', 'categorized', 'split', 'confirmed', 'detected', 'valued', 'topped_up', 'attached', 'previewed', 'committed', 'closed', 'reviewed', 'shared', 'repaid', 'forgiven', 'filed');--> statement-breakpoint
CREATE TABLE "assistant_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"token_id" uuid,
	"grant_id" uuid,
	"subject" "assistant_action_subject" NOT NULL,
	"verb" "assistant_action_verb" NOT NULL,
	"row_count" integer NOT NULL,
	"row_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"month" date,
	CONSTRAINT "assistant_actions_one_access" CHECK (num_nonnulls("assistant_actions"."token_id", "assistant_actions"."grant_id") = 1),
	CONSTRAINT "assistant_actions_row_count" CHECK ("assistant_actions"."row_count" >= 0),
	CONSTRAINT "assistant_actions_row_ids_size" CHECK (cardinality("assistant_actions"."row_ids") <= 500 and array_position("assistant_actions"."row_ids", null) is null),
	CONSTRAINT "assistant_actions_month" CHECK ("assistant_actions"."month" is null or (extract(day from "assistant_actions"."month") = 1 and "assistant_actions"."subject" = 'months'))
);
--> statement-breakpoint
ALTER TABLE "assistant_actions" ADD CONSTRAINT "assistant_actions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_actions" ADD CONSTRAINT "assistant_actions_token_id_personal_access_tokens_id_fk" FOREIGN KEY ("token_id") REFERENCES "public"."personal_access_tokens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_actions" ADD CONSTRAINT "assistant_actions_grant_id_oauth_grants_id_fk" FOREIGN KEY ("grant_id") REFERENCES "public"."oauth_grants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistant_actions_user_id_created_at_index" ON "assistant_actions" USING btree ("user_id","created_at");--> statement-breakpoint
-- Composite keys (ADR 0009): an entry names a token or a connected app of
-- its own owner.
ALTER TABLE "personal_access_tokens" ADD CONSTRAINT "personal_access_tokens_id_owner_unique" UNIQUE ("id", "user_id");--> statement-breakpoint
ALTER TABLE "oauth_grants" ADD CONSTRAINT "oauth_grants_id_owner_unique" UNIQUE ("id", "user_id");--> statement-breakpoint
ALTER TABLE "assistant_actions" ADD CONSTRAINT "assistant_actions_token_id_owner_fk" FOREIGN KEY ("token_id", "user_id") REFERENCES "personal_access_tokens" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assistant_actions" ADD CONSTRAINT "assistant_actions_grant_id_owner_fk" FOREIGN KEY ("grant_id", "user_id") REFERENCES "oauth_grants" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
CREATE INDEX "assistant_actions_token_id_index" ON "assistant_actions" USING btree ("token_id");--> statement-breakpoint
CREATE INDEX "assistant_actions_grant_id_index" ON "assistant_actions" USING btree ("grant_id");--> statement-breakpoint
CREATE TRIGGER "assistant_actions_set_updated_at" BEFORE UPDATE ON "assistant_actions" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "assistant_actions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assistant_actions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "assistant_actions_owner" ON "assistant_actions" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "assistant_actions_not_for_admins" AFTER INSERT ON "assistant_actions" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
