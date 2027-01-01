-- #1954 the exports of four more crypto platforms are read, each on its own
-- platform's account. No existing row changes: an account made under one of
-- these names before keeps the provider `other`, which takes every export.
--> statement-breakpoint
ALTER TYPE "public"."crypto_exchange_provider" ADD VALUE 'kraken' BEFORE 'other';--> statement-breakpoint
ALTER TYPE "public"."crypto_exchange_provider" ADD VALUE 'bitpanda' BEFORE 'other';--> statement-breakpoint
ALTER TYPE "public"."crypto_exchange_provider" ADD VALUE 'crypto_com' BEFORE 'other';--> statement-breakpoint
ALTER TYPE "public"."crypto_exchange_provider" ADD VALUE 'bitstamp' BEFORE 'other';--> statement-breakpoint
ALTER TYPE "public"."crypto_import_format" ADD VALUE 'kraken_csv';--> statement-breakpoint
ALTER TYPE "public"."crypto_import_format" ADD VALUE 'bitpanda_csv';--> statement-breakpoint
ALTER TYPE "public"."crypto_import_format" ADD VALUE 'crypto_com_csv';--> statement-breakpoint
ALTER TYPE "public"."crypto_import_format" ADD VALUE 'bitstamp_csv';
