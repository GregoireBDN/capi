-- #889: a receipt (photo or PDF) kept in the vault, attached to one operation.
-- Existing documents are PDFs that name no operation: nothing to fix.
ALTER TYPE "public"."document_kind" ADD VALUE 'receipt';--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "transaction_id" uuid;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "media_type" text DEFAULT 'application/pdf' NOT NULL;--> statement-breakpoint
-- #889: one receipt per operation.
CREATE UNIQUE INDEX "documents_user_id_transaction_id_unique" ON "documents" USING btree ("user_id","transaction_id") WHERE "documents"."transaction_id" is not null;--> statement-breakpoint
-- #889: a PDF, or one of the photo types a phone sends.
ALTER TABLE "documents" ADD CONSTRAINT "documents_media_type" CHECK ("documents"."media_type" in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'));--> statement-breakpoint
-- #889: a photo is kept only as a receipt (kind::text: the value is new here).
ALTER TABLE "documents" ADD CONSTRAINT "documents_image_is_receipt" CHECK ("documents"."media_type" = 'application/pdf' or "documents"."kind"::text = 'receipt');--> statement-breakpoint
-- #889: only a receipt names an operation.
ALTER TABLE "documents" ADD CONSTRAINT "documents_transaction_is_receipt" CHECK ("documents"."transaction_id" is null or "documents"."kind"::text = 'receipt');--> statement-breakpoint
-- #889: a receipt names an operation of its own owner; deleting the operation
-- keeps the receipt in the vault, unlinked.
ALTER TABLE "documents" ADD CONSTRAINT "documents_transaction_id_owner_fk" FOREIGN KEY ("transaction_id", "user_id") REFERENCES "transactions" ("id", "user_id") ON DELETE SET NULL ("transaction_id");
