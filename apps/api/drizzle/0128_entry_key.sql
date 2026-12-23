-- A key also names an addition by hand (#1294), so its answer can be lost
-- without a duplicate. Still never on a bank row. Existing rows all pass: a
-- captured line is always entered by hand.
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_capture_key_form";--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_capture_key_form" CHECK ("transactions"."capture_key" is null or ("transactions"."manual" and "transactions"."capture_key" ~ '^[A-Za-z0-9_.:-]{8,100}$'));