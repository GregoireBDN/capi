-- #1712 the user's own words: what « la salle » names when they ask the
-- assistant something, written only when they say it themselves. A new
-- private table: no existing rows.
CREATE TABLE "assistant_words" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"word" text NOT NULL,
	"word_index" char(64),
	"account_id" uuid,
	"category_id" uuid,
	"contact_id" uuid,
	"envelope_id" uuid,
	"shop" text,
	CONSTRAINT "assistant_words_names_one_thing" CHECK (num_nonnulls("assistant_words"."account_id", "assistant_words"."category_id", "assistant_words"."contact_id", "assistant_words"."envelope_id", "assistant_words"."shop") = 1)
);
--> statement-breakpoint
ALTER TABLE "assistant_words" ADD CONSTRAINT "assistant_words_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_words" ADD CONSTRAINT "assistant_words_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_words" ADD CONSTRAINT "assistant_words_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_words" ADD CONSTRAINT "assistant_words_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_words" ADD CONSTRAINT "assistant_words_envelope_id_envelopes_id_fk" FOREIGN KEY ("envelope_id") REFERENCES "public"."envelopes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "assistant_words_word_unique" ON "assistant_words" USING btree ("user_id",coalesce("word_index", lower("word")));--> statement-breakpoint
CREATE INDEX "assistant_words_account_id_index" ON "assistant_words" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "assistant_words_category_id_index" ON "assistant_words" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "assistant_words_contact_id_index" ON "assistant_words" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "assistant_words_envelope_id_index" ON "assistant_words" USING btree ("envelope_id");--> statement-breakpoint
-- Composite keys (ADR 0009): a word names something of its own owner.
ALTER TABLE "assistant_words" ADD CONSTRAINT "assistant_words_account_id_owner_fk" FOREIGN KEY ("account_id", "user_id") REFERENCES "accounts" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assistant_words" ADD CONSTRAINT "assistant_words_category_id_owner_fk" FOREIGN KEY ("category_id", "user_id") REFERENCES "categories" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assistant_words" ADD CONSTRAINT "assistant_words_contact_id_owner_fk" FOREIGN KEY ("contact_id", "user_id") REFERENCES "contacts" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assistant_words" ADD CONSTRAINT "assistant_words_envelope_id_owner_fk" FOREIGN KEY ("envelope_id", "user_id") REFERENCES "envelopes" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
-- Both texts are under the user's key (#746): none in clear once the user
-- moved, bounded and never blank while clear.
ALTER TABLE "assistant_words" ADD CONSTRAINT "assistant_words_word_length" CHECK ("word" LIKE 'ut:v1:%' OR (char_length("word") <= 60 AND btrim("word") <> ''));--> statement-breakpoint
ALTER TABLE "assistant_words" ADD CONSTRAINT "assistant_words_shop_length" CHECK ("shop" LIKE 'ut:v1:%' OR (char_length("shop") <= 255 AND btrim("shop") <> ''));--> statement-breakpoint
CREATE TRIGGER "assistant_words_user_text" BEFORE INSERT OR UPDATE OF "word", "shop" ON "assistant_words" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('word', 'shop');--> statement-breakpoint
-- A word under the user's key always carries its hash, a clear one never.
ALTER TABLE "assistant_words" ADD CONSTRAINT "assistant_words_word_index_hex" CHECK ("word_index" IS NULL OR "word_index" ~ '^[0-9a-f]{64}$');--> statement-breakpoint
ALTER TABLE "assistant_words" ADD CONSTRAINT "assistant_words_word_index_with_encrypted_word" CHECK (("word_index" IS NOT NULL) = ("word" LIKE 'ut:v1:%'));--> statement-breakpoint
CREATE TRIGGER "assistant_words_set_updated_at" BEFORE UPDATE ON "assistant_words" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "assistant_words" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assistant_words" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "assistant_words_owner" ON "assistant_words" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "assistant_words_not_for_admins" AFTER INSERT ON "assistant_words" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();
