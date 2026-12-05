CREATE TYPE "public"."document_kind" AS ENUM('bank_statement', 'payslip', 'other');--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"kind" "document_kind" NOT NULL,
	"account_id" uuid,
	"import_id" uuid,
	"period_start" date,
	"period_end" date,
	"size_bytes" integer NOT NULL,
	"title" text NOT NULL,
	"content_hash" varchar(64),
	"file_key" text NOT NULL,
	CONSTRAINT "documents_size" CHECK ("documents"."size_bytes" between 1 and 10485760),
	CONSTRAINT "documents_period" CHECK (("documents"."period_start" is null) = ("documents"."period_end" is null) and ("documents"."period_start" is null or "documents"."period_start" <= "documents"."period_end")),
	CONSTRAINT "documents_title_encrypted" CHECK ("documents"."title" like 'dt:v1:%'),
	CONSTRAINT "documents_file_key_wrapped" CHECK ("documents"."file_key" like 'uk:v1:%' or "documents"."file_key" like 'pk:v1:%'),
	CONSTRAINT "documents_hash_once_wrapped" CHECK (("documents"."content_hash" is null) = ("documents"."file_key" like 'pk:v1:%') and ("documents"."content_hash" is null or "documents"."content_hash" ~ '^[0-9a-f]{64}$'))
);
--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD COLUMN "vault_open_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "documents_user_id_period_start_index" ON "documents" USING btree ("user_id","period_start");--> statement-breakpoint
CREATE UNIQUE INDEX "documents_user_id_content_hash_unique" ON "documents" USING btree ("user_id","content_hash") WHERE "documents"."content_hash" is not null;--> statement-breakpoint
-- #789: a vault is open on a live session only.
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_vault_open_live" CHECK ("refresh_tokens"."vault_open_until" is null or "refresh_tokens"."revoked_at" is null);--> statement-breakpoint
-- #789: a document names an account and an import of its own owner; deleting
-- either keeps the document, unlinked.
ALTER TABLE "documents" ADD CONSTRAINT "documents_account_id_owner_fk" FOREIGN KEY ("account_id", "user_id") REFERENCES "accounts" ("id", "user_id") ON DELETE SET NULL ("account_id");--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_import_id_owner_fk" FOREIGN KEY ("import_id", "user_id") REFERENCES "imports" ("id", "user_id") ON DELETE SET NULL ("import_id");--> statement-breakpoint
CREATE TRIGGER "documents_set_updated_at" BEFORE UPDATE ON "documents" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
ALTER TABLE "documents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "documents_owner" ON "documents" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
-- #704: an admin account holds no document.
CREATE TRIGGER "documents_not_for_admins" AFTER INSERT ON "documents" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
-- #789: at most 1 GB of documents per user, whatever the write path. One
-- user's writes take turns, so two uploads at once can't both pass.
CREATE FUNCTION documents_within_quota() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('documents:' || NEW.user_id::text));
    IF (SELECT coalesce(sum(size_bytes), 0) FROM documents
         WHERE user_id = NEW.user_id AND id <> NEW.id) + NEW.size_bytes > 1073741824 THEN
      RAISE EXCEPTION 'documents over 1 GB'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'documents_quota', TABLE = 'documents';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "documents_within_quota" BEFORE INSERT OR UPDATE OF "size_bytes", "user_id" ON "documents"
  FOR EACH ROW EXECUTE FUNCTION documents_within_quota();--> statement-breakpoint
-- #789: a vault is open only on a live session; revoking the token (sign-out,
-- rotation, reuse) closes it in the same statement.
CREATE FUNCTION refresh_tokens_close_vault() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF NEW.revoked_at IS NOT NULL THEN
      NEW.vault_open_until := NULL;
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "refresh_tokens_close_vault" BEFORE INSERT OR UPDATE OF "revoked_at", "vault_open_until" ON "refresh_tokens"
  FOR EACH ROW EXECUTE FUNCTION refresh_tokens_close_vault();
