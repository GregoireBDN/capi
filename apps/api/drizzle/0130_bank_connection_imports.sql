-- #1313 an import may come from a bank connection (ADR 0014): its rows are
-- the operations read. Its period is the days read, always known: they are
-- read again once it is undone. Compared as text: a value added to an enum
-- cannot be used in the same transaction. Existing rows: none has it.
ALTER TYPE "public"."import_source" ADD VALUE 'bank_connection';--> statement-breakpoint
ALTER TABLE "imports" ADD CONSTRAINT "imports_connection_days" CHECK ("imports"."source"::text <> 'bank_connection' OR ("imports"."period_start" IS NOT NULL AND "imports"."period_end" IS NOT NULL));
