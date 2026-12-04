CREATE TYPE "public"."shared_claim_noter" AS ENUM('creditor', 'debtor');--> statement-breakpoint
ALTER TABLE "shared_claims" ADD COLUMN "noted_by" "shared_claim_noter" DEFAULT 'creditor' NOT NULL;--> statement-breakpoint
-- #705: either side notes a shared claim; the other answers it. The one who
-- owes may now note « X a payé pour moi » (their `i_owe`), so their share
-- (`to_receivable_id`) is removed like the creditor's: the claim stays,
-- marked removed by its null receivable. Whether the side that answers may
-- let its share go is said by `shared_claims_sides` below.
ALTER TABLE "shared_claims" DROP CONSTRAINT "shared_claims_to_receivable_owner_fk";--> statement-breakpoint
ALTER TABLE "shared_claims" ADD CONSTRAINT "shared_claims_to_receivable_owner_fk" FOREIGN KEY ("to_receivable_id", "to_user_id") REFERENCES "receivables" ("id", "user_id") ON DELETE SET NULL ("to_receivable_id");--> statement-breakpoint
-- A claim joins the two members of an accepted link. The one who noted it
-- writes its title, day and amount; the other writes their answer. Each
-- side writes its own share (the creditor `from_receivable_id`, the one who
-- owes `to_receivable_id`) and what it settled itself. A share never moves
-- to another; the noter's, once removed, never comes back. The side that
-- answers keeps its share while the noter keeps theirs: the one who owes
-- disputes instead (#561), the creditor may unlink it from their expense
-- and link it again (#705). A new amount asks again.
CREATE OR REPLACE FUNCTION shared_claims_sides() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE
    me uuid := app_user_id();
    noter uuid;
    answerer uuid;
  BEGIN
    noter := CASE WHEN NEW.noted_by = 'creditor' THEN NEW.from_user_id ELSE NEW.to_user_id END;
    answerer := CASE WHEN NEW.noted_by = 'creditor' THEN NEW.to_user_id ELSE NEW.from_user_id END;
    IF TG_OP = 'INSERT' THEN
      IF noter IS DISTINCT FROM me OR NEW.state <> 'new'
         OR NEW.dispute_note IS NOT NULL
         OR (NEW.noted_by = 'creditor'
             AND (NEW.to_receivable_id IS NOT NULL OR NEW.to_repaid_cents <> 0))
         OR (NEW.noted_by = 'debtor'
             AND (NEW.from_receivable_id IS NOT NULL OR NEW.from_repaid_cents <> 0
                  OR NEW.from_forgiven_cents <> 0)) THEN
        RAISE EXCEPTION 'a claim is noted by one side and answered by the other'
          USING ERRCODE = 'check_violation';
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM contact_links l
         WHERE l.id = NEW.link_id AND l.accepted_at IS NOT NULL
           AND ((l.from_user_id = NEW.from_user_id AND l.to_user_id = NEW.to_user_id)
             OR (l.to_user_id = NEW.from_user_id AND l.from_user_id = NEW.to_user_id))) THEN
        RAISE EXCEPTION 'a claim joins the two members of an accepted link'
          USING ERRCODE = 'check_violation';
      END IF;
      RETURN NEW;
    END IF;
    IF NEW.link_id IS DISTINCT FROM OLD.link_id
       OR NEW.from_user_id IS DISTINCT FROM OLD.from_user_id
       OR NEW.to_user_id IS DISTINCT FROM OLD.to_user_id
       OR NEW.noted_by IS DISTINCT FROM OLD.noted_by
       OR (OLD.from_receivable_id IS NOT NULL AND NEW.from_receivable_id IS NOT NULL
           AND NEW.from_receivable_id <> OLD.from_receivable_id)
       OR (OLD.to_receivable_id IS NOT NULL AND NEW.to_receivable_id IS NOT NULL
           AND NEW.to_receivable_id <> OLD.to_receivable_id)
       OR (NEW.noted_by = 'creditor' AND OLD.from_receivable_id IS NULL
           AND NEW.from_receivable_id IS NOT NULL)
       OR (NEW.noted_by = 'debtor' AND OLD.to_receivable_id IS NULL
           AND NEW.to_receivable_id IS NOT NULL) THEN
      RAISE EXCEPTION 'a claim keeps its link, its people and its shares'
        USING ERRCODE = 'check_violation';
    END IF;
    IF me IS DISTINCT FROM noter AND (
         NEW.title IS DISTINCT FROM OLD.title
         OR NEW.booked_on IS DISTINCT FROM OLD.booked_on
         OR NEW.amount_cents IS DISTINCT FROM OLD.amount_cents) THEN
      RAISE EXCEPTION 'only the one who noted a claim changes it'
        USING ERRCODE = 'check_violation';
    END IF;
    IF me IS DISTINCT FROM NEW.from_user_id AND (
         NEW.from_receivable_id IS DISTINCT FROM OLD.from_receivable_id
         OR NEW.from_repaid_cents IS DISTINCT FROM OLD.from_repaid_cents
         OR NEW.from_forgiven_cents IS DISTINCT FROM OLD.from_forgiven_cents) THEN
      RAISE EXCEPTION 'only the creditor writes their side of a claim'
        USING ERRCODE = 'check_violation';
    END IF;
    IF me IS DISTINCT FROM NEW.to_user_id AND (
         NEW.to_receivable_id IS DISTINCT FROM OLD.to_receivable_id
         OR NEW.to_repaid_cents IS DISTINCT FROM OLD.to_repaid_cents) THEN
      RAISE EXCEPTION 'only the one who owes writes their side of a claim'
        USING ERRCODE = 'check_violation';
    END IF;
    IF me IS DISTINCT FROM answerer AND (
         NEW.state IS DISTINCT FROM OLD.state
         OR NEW.dispute_note IS DISTINCT FROM OLD.dispute_note) THEN
      -- A new amount asks the other again: the one exception.
      IF NOT (NEW.amount_cents IS DISTINCT FROM OLD.amount_cents
              AND NEW.state = 'new' AND NEW.dispute_note IS NULL) THEN
        RAISE EXCEPTION 'only the other side answers a claim'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    IF NEW.amount_cents IS DISTINCT FROM OLD.amount_cents
       AND (NEW.state <> 'new' OR NEW.dispute_note IS NOT NULL) THEN
      RAISE EXCEPTION 'a new amount is asked again'
        USING ERRCODE = 'check_violation';
    END IF;
    -- The one who owes keeps the share a creditor noted while the creditor
    -- keeps theirs: they dispute it instead. Deleting their account lets
    -- it go.
    IF NEW.noted_by = 'creditor' AND OLD.to_receivable_id IS NOT NULL
       AND NEW.to_receivable_id IS NULL AND NEW.from_receivable_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM users WHERE id = NEW.to_user_id) THEN
      RAISE EXCEPTION 'a share noted by the other side is disputed, not removed'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;
