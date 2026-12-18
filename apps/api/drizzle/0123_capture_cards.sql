-- #1018 which account a card pays from: the Apple Pay shortcut names the
-- card, the first payment from a new name asks the owner, later ones land on
-- the account chosen. A new private table: no existing rows.
CREATE TABLE "capture_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"name" text NOT NULL,
	"account_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "capture_cards" ADD CONSTRAINT "capture_cards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capture_cards" ADD CONSTRAINT "capture_cards_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "capture_cards_account_id_index" ON "capture_cards" USING btree ("account_id");--> statement-breakpoint
-- Composite key (ADR 0009): a card pays from an account of its own owner.
ALTER TABLE "capture_cards" ADD CONSTRAINT "capture_cards_account_id_owner_fk" FOREIGN KEY ("account_id", "user_id") REFERENCES "accounts" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
-- The card name is under the user's key (#746): no clear text once the user
-- moved, at most 100 characters while clear.
ALTER TABLE "capture_cards" ADD CONSTRAINT "capture_cards_name_length" CHECK ("name" LIKE 'ut:v1:%' OR char_length("name") <= 100);--> statement-breakpoint
CREATE TRIGGER "capture_cards_user_text" BEFORE INSERT OR UPDATE OF "name" ON "capture_cards" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('name');--> statement-breakpoint
CREATE TRIGGER "capture_cards_set_updated_at" BEFORE UPDATE ON "capture_cards" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "capture_cards" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "capture_cards" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "capture_cards_owner" ON "capture_cards" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "capture_cards_not_for_admins" AFTER INSERT ON "capture_cards" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
