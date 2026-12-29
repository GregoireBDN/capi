-- The exports of BNP Paribas, LCL (#1653) and Trade Republic (#1654), read without a saved format; existing imports are untouched.
ALTER TYPE "public"."import_source" ADD VALUE 'bnp_csv';--> statement-breakpoint
ALTER TYPE "public"."import_source" ADD VALUE 'lcl_csv';--> statement-breakpoint
ALTER TYPE "public"."import_source" ADD VALUE 'trade_republic_csv';