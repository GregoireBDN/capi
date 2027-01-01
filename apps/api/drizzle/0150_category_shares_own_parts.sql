-- #1879 each shared category keeps its own part: a person has no general part
-- any more (« bizarre de mettre 60-40 alors qu'il n'y a qu'un élément qui est
-- en 60-40 »). A category that followed it keeps the value it had.
UPDATE "category_shares" s SET "bps" = c."usual_share_bps" FROM "contacts" c WHERE c."id" = s."contact_id" AND s."bps" IS NULL;--> statement-breakpoint
-- The deferred checks of these rows, before their table changes.
SET CONSTRAINTS ALL IMMEDIATE;--> statement-breakpoint
SET CONSTRAINTS ALL DEFERRED;--> statement-breakpoint
ALTER TABLE "category_shares" DROP CONSTRAINT "category_shares_bps_range";--> statement-breakpoint
ALTER TABLE "category_shares" ALTER COLUMN "bps" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "category_shares" ADD CONSTRAINT "category_shares_bps_range" CHECK ("category_shares"."bps" >= 1 and "category_shares"."bps" <= 10000);--> statement-breakpoint
DROP TRIGGER "contacts_usual_share_within_whole" ON "contacts";--> statement-breakpoint
ALTER TABLE "contacts" DROP CONSTRAINT "contacts_usual_share_range";--> statement-breakpoint
ALTER TABLE "contacts" DROP COLUMN "usual_share_bps";--> statement-breakpoint
-- The parts of one category never exceed the whole, at the end of the
-- transaction (« 60-40 » turned into « 40-60 » passes through 80-60).
CREATE OR REPLACE FUNCTION "category_shares_within_whole"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "categories" WHERE "id" = NEW."category_id" FOR UPDATE;
  IF (SELECT sum("bps") FROM "category_shares" WHERE "category_id" = NEW."category_id") > 10000 THEN
    RAISE EXCEPTION 'the parts of a shared category exceed the whole'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'category_shares_within_whole';
  END IF;
  RETURN NULL;
END $$;
