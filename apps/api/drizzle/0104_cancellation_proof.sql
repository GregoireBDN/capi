-- #948: a cancellation proof (the provider's letter, a PDF or a photo) kept
-- in the vault, attached to one subscription. Existing documents name no
-- subscription and are receipts or PDFs: nothing to fix.
ALTER TYPE "public"."document_kind" ADD VALUE 'cancellation';--> statement-breakpoint
ALTER TABLE "documents" DROP CONSTRAINT "documents_image_is_receipt";--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "recurring_item_id" uuid;--> statement-breakpoint
-- #948: one cancellation proof per subscription.
CREATE UNIQUE INDEX "documents_user_id_recurring_item_id_unique" ON "documents" USING btree ("user_id","recurring_item_id") WHERE "documents"."recurring_item_id" is not null;--> statement-breakpoint
-- #889, #948: a photo is kept only as a receipt or a cancellation proof
-- (kind::text: the value is new here).
ALTER TABLE "documents" ADD CONSTRAINT "documents_image_kind" CHECK ("documents"."media_type" = 'application/pdf' or "documents"."kind"::text in ('receipt', 'cancellation'));--> statement-breakpoint
-- #948: only a cancellation proof names a subscription.
ALTER TABLE "documents" ADD CONSTRAINT "documents_recurring_item_is_cancellation" CHECK ("documents"."recurring_item_id" is null or "documents"."kind"::text = 'cancellation');--> statement-breakpoint
-- #948: a proof names a subscription of its own owner; deleting the
-- subscription keeps the proof in the vault, unlinked.
ALTER TABLE "documents" ADD CONSTRAINT "documents_recurring_item_id_owner_fk" FOREIGN KEY ("recurring_item_id", "user_id") REFERENCES "recurring_items" ("id", "user_id") ON DELETE SET NULL ("recurring_item_id");
