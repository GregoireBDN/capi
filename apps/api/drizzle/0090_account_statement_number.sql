-- #793: the keyed hash (HMAC-SHA-256) of the account number printed on a
-- bank statement PDF, learnt on import so the next PDF finds its account.
-- The number itself is never stored. Existing rows: none has one.
ALTER TABLE "accounts" ADD COLUMN "statement_number_hash" char(64);--> statement-breakpoint
-- One account per statement number and user.
CREATE UNIQUE INDEX "accounts_user_statement_number_unique" ON "accounts" USING btree ("user_id","statement_number_hash") WHERE "accounts"."statement_number_hash" IS NOT NULL;--> statement-breakpoint
-- Bank accounts only, and a hex HMAC, never a number in clear.
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_statement_number_hash_bank" CHECK ("accounts"."statement_number_hash" IS NULL OR ("accounts"."type"::text IN ('checking', 'savings') AND "accounts"."statement_number_hash" ~ '^[0-9a-f]{64}$'));
