-- « Toujours régler d'avance » (#1070): per contact, money in from them
-- repays what they owe, then pays their shared charges to come ahead,
-- without asking. Off for every existing contact; no other row changes.
--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "always_pay_ahead" boolean DEFAULT false NOT NULL;
