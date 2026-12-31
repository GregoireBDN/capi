-- A friend's email shows the shared expenses in full, amounts included (the
-- owner, 2026-12-31). The queue keeps their ids only, read when the email
-- goes: its text still never holds an amount. Existing rows: null, their
-- email says what it said.
ALTER TABLE "notification_queue" ADD COLUMN "claim_ids" uuid[];--> statement-breakpoint
-- As many as a repayment request may list.
ALTER TABLE "notification_queue" ADD CONSTRAINT "notification_queue_claims_count" CHECK ("notification_queue"."claim_ids" is null or cardinality("notification_queue"."claim_ids") between 1 and 100);
