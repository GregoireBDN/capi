CREATE TYPE "public"."shared_claim_state" AS ENUM('new', 'accepted', 'disputed');--> statement-breakpoint
CREATE TABLE "contact_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"from_user_id" uuid DEFAULT app_user_id() NOT NULL,
	"from_contact_id" uuid NOT NULL,
	"to_email" varchar(255) NOT NULL,
	"to_user_id" uuid,
	"to_contact_id" uuid,
	"accepted_at" timestamp with time zone,
	CONSTRAINT "contact_links_accepted_together" CHECK (("contact_links"."to_user_id" is null) = ("contact_links"."accepted_at" is null) and ("contact_links"."to_user_id" is null) = ("contact_links"."to_contact_id" is null)),
	CONSTRAINT "contact_links_two_people" CHECK ("contact_links"."to_user_id" is null or "contact_links"."to_user_id" <> "contact_links"."from_user_id"),
	CONSTRAINT "contact_links_email_lower" CHECK ("contact_links"."to_email" = lower("contact_links"."to_email"))
);
--> statement-breakpoint
CREATE TABLE "shared_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"link_id" uuid NOT NULL,
	"from_user_id" uuid DEFAULT app_user_id() NOT NULL,
	"from_receivable_id" uuid,
	"to_user_id" uuid NOT NULL,
	"to_receivable_id" uuid,
	"title" varchar(80) NOT NULL,
	"booked_on" date NOT NULL,
	"amount_cents" bigint NOT NULL,
	"state" "shared_claim_state" DEFAULT 'new' NOT NULL,
	"dispute_note" text,
	"from_repaid_cents" bigint DEFAULT 0 NOT NULL,
	"from_forgiven_cents" bigint DEFAULT 0 NOT NULL,
	"to_repaid_cents" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "shared_claims_amount_positive" CHECK ("shared_claims"."amount_cents" > 0),
	CONSTRAINT "shared_claims_two_people" CHECK ("shared_claims"."to_user_id" <> "shared_claims"."from_user_id"),
	CONSTRAINT "shared_claims_settled_within_amount" CHECK ("shared_claims"."from_repaid_cents" >= 0 and "shared_claims"."from_forgiven_cents" >= 0 and "shared_claims"."to_repaid_cents" >= 0 and "shared_claims"."from_repaid_cents" + "shared_claims"."from_forgiven_cents" <= "shared_claims"."amount_cents" and "shared_claims"."to_repaid_cents" <= "shared_claims"."amount_cents"),
	CONSTRAINT "shared_claims_dispute_has_note" CHECK (("shared_claims"."state" = 'disputed') = ("shared_claims"."dispute_note" is not null))
);
--> statement-breakpoint
ALTER TABLE "receivable_payments" ADD COLUMN "mirrored" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "contact_links" ADD CONSTRAINT "contact_links_from_user_id_users_id_fk" FOREIGN KEY ("from_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_links" ADD CONSTRAINT "contact_links_to_user_id_users_id_fk" FOREIGN KEY ("to_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_claims" ADD CONSTRAINT "shared_claims_link_id_contact_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."contact_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_claims" ADD CONSTRAINT "shared_claims_from_user_id_users_id_fk" FOREIGN KEY ("from_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_claims" ADD CONSTRAINT "shared_claims_to_user_id_users_id_fk" FOREIGN KEY ("to_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "contact_links_from_contact_unique" ON "contact_links" USING btree ("from_contact_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contact_links_to_contact_unique" ON "contact_links" USING btree ("to_contact_id");--> statement-breakpoint
CREATE INDEX "contact_links_to_user_id_index" ON "contact_links" USING btree ("to_user_id");--> statement-breakpoint
CREATE INDEX "contact_links_to_email_index" ON "contact_links" USING btree ("to_email");--> statement-breakpoint
CREATE UNIQUE INDEX "shared_claims_from_receivable_unique" ON "shared_claims" USING btree ("from_receivable_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shared_claims_to_receivable_unique" ON "shared_claims" USING btree ("to_receivable_id");--> statement-breakpoint
CREATE INDEX "shared_claims_link_id_index" ON "shared_claims" USING btree ("link_id");--> statement-breakpoint
CREATE INDEX "shared_claims_from_user_id_index" ON "shared_claims" USING btree ("from_user_id");--> statement-breakpoint
CREATE INDEX "shared_claims_to_user_id_index" ON "shared_claims" USING btree ("to_user_id");--> statement-breakpoint
ALTER TABLE "receivable_payments" ADD CONSTRAINT "receivable_payments_mirrored_alone" CHECK (not "receivable_payments"."mirrored" or ("receivable_payments"."transaction_id" is null and "receivable_payments"."offset_id" is null));--> statement-breakpoint
-- #561, ADR 0009 § 5: a contact linked to a Capi user. `contact_links` and
-- `shared_claims` are SHARED tables: no `user_id`, read and written by their
-- two members only, each member writing only its own columns. No private
-- row of one user is ever readable by the other.
--
-- Each side names only its own rows: composite keys (row, user).
ALTER TABLE "contact_links" ADD CONSTRAINT "contact_links_from_contact_owner_fk" FOREIGN KEY ("from_contact_id", "from_user_id") REFERENCES "contacts" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "contact_links" ADD CONSTRAINT "contact_links_to_contact_owner_fk" FOREIGN KEY ("to_contact_id", "to_user_id") REFERENCES "contacts" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
-- The one who noted it removed their share: the claim stays (the other side
-- may have repaid some), marked removed by its null receivable.
ALTER TABLE "shared_claims" ADD CONSTRAINT "shared_claims_from_receivable_owner_fk" FOREIGN KEY ("from_receivable_id", "from_user_id") REFERENCES "receivables" ("id", "user_id") ON DELETE SET NULL ("from_receivable_id");--> statement-breakpoint
-- The one who owes can't delete their side while the claim holds it (checked
-- at the end of the statement, so deleting the user or the link still works).
ALTER TABLE "shared_claims" ADD CONSTRAINT "shared_claims_to_receivable_owner_fk" FOREIGN KEY ("to_receivable_id", "to_user_id") REFERENCES "receivables" ("id", "user_id") ON DELETE NO ACTION;--> statement-breakpoint
-- One link per pair of people.
CREATE UNIQUE INDEX "contact_links_one_per_pair" ON "contact_links" (least("from_user_id", "to_user_id"), greatest("from_user_id", "to_user_id")) WHERE "to_user_id" IS NOT NULL;--> statement-breakpoint
CREATE TRIGGER "contact_links_set_updated_at" BEFORE UPDATE ON "contact_links" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "shared_claims_set_updated_at" BEFORE UPDATE ON "shared_claims" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- The signed-in user's email, lower case: how a link request finds them.
CREATE FUNCTION app_user_email() RETURNS text
  LANGUAGE sql STABLE AS $$
  SELECT lower(email) FROM users WHERE id = app_user_id()
$$;--> statement-breakpoint
ALTER TABLE "contact_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "contact_links" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Read by its two members, and by the person asked before they answer.
CREATE POLICY "contact_links_members" ON "contact_links"
  USING ("from_user_id" = (SELECT app_user_id())
         OR "to_user_id" = (SELECT app_user_id())
         OR ("to_user_id" IS NULL AND "to_email" = (SELECT app_user_email())))
  WITH CHECK ("from_user_id" = (SELECT app_user_id())
         OR "to_user_id" = (SELECT app_user_id()));--> statement-breakpoint
ALTER TABLE "shared_claims" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "shared_claims" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "shared_claims_members" ON "shared_claims"
  USING ("from_user_id" = (SELECT app_user_id()) OR "to_user_id" = (SELECT app_user_id()))
  WITH CHECK ("from_user_id" = (SELECT app_user_id()) OR "to_user_id" = (SELECT app_user_id()));--> statement-breakpoint
-- Each side writes its own columns: the asker asks (never accepted at
-- once), only the person asked accepts, for themselves, with their own
-- email; who asked, which contact and which email never change.
CREATE FUNCTION contact_links_sides() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.to_user_id IS NOT NULL OR NEW.accepted_at IS NOT NULL THEN
        RAISE EXCEPTION 'a link is asked first, then accepted'
          USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.to_email = (SELECT lower(email) FROM users WHERE id = NEW.from_user_id) THEN
        RAISE EXCEPTION 'a link joins two people'
          USING ERRCODE = 'check_violation';
      END IF;
      RETURN NEW;
    END IF;
    IF NEW.from_user_id IS DISTINCT FROM OLD.from_user_id
       OR NEW.from_contact_id IS DISTINCT FROM OLD.from_contact_id
       OR NEW.to_email IS DISTINCT FROM OLD.to_email
       OR (OLD.to_user_id IS NOT NULL AND NEW.to_user_id IS DISTINCT FROM OLD.to_user_id) THEN
      RAISE EXCEPTION 'who asked, whom and for which contact never change'
        USING ERRCODE = 'check_violation';
    END IF;
    IF (NEW.to_user_id IS DISTINCT FROM OLD.to_user_id
        OR NEW.to_contact_id IS DISTINCT FROM OLD.to_contact_id
        OR NEW.accepted_at IS DISTINCT FROM OLD.accepted_at)
       AND (NEW.to_user_id IS DISTINCT FROM app_user_id()
            OR NEW.to_email IS DISTINCT FROM app_user_email()) THEN
      RAISE EXCEPTION 'only the person asked accepts a link'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "contact_links_sides" BEFORE INSERT OR UPDATE ON "contact_links"
  FOR EACH ROW EXECUTE FUNCTION contact_links_sides();--> statement-breakpoint
-- A claim joins the two members of an accepted link; the one who notes it
-- writes the claim (title, day, amount, what they settled), the one who
-- owes writes their answer and what they repaid. A new amount asks again.
CREATE FUNCTION shared_claims_sides() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE me uuid := app_user_id();
  BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.from_user_id IS DISTINCT FROM me
         OR NEW.to_receivable_id IS NOT NULL OR NEW.to_repaid_cents <> 0
         OR NEW.state <> 'new' THEN
        RAISE EXCEPTION 'a claim is noted by the one it is owed to'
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
       OR (NEW.from_receivable_id IS NOT NULL
           AND NEW.from_receivable_id IS DISTINCT FROM OLD.from_receivable_id) THEN
      RAISE EXCEPTION 'a claim keeps its link, its people and its share'
        USING ERRCODE = 'check_violation';
    END IF;
    IF me IS DISTINCT FROM NEW.from_user_id AND (
         NEW.title IS DISTINCT FROM OLD.title
         OR NEW.booked_on IS DISTINCT FROM OLD.booked_on
         OR NEW.amount_cents IS DISTINCT FROM OLD.amount_cents
         OR NEW.from_repaid_cents IS DISTINCT FROM OLD.from_repaid_cents
         OR NEW.from_forgiven_cents IS DISTINCT FROM OLD.from_forgiven_cents) THEN
      RAISE EXCEPTION 'only the one who noted a claim changes it'
        USING ERRCODE = 'check_violation';
    END IF;
    IF me IS DISTINCT FROM NEW.to_user_id AND (
         NEW.to_receivable_id IS DISTINCT FROM OLD.to_receivable_id
         OR NEW.to_repaid_cents IS DISTINCT FROM OLD.to_repaid_cents
         OR NEW.state IS DISTINCT FROM OLD.state
         OR NEW.dispute_note IS DISTINCT FROM OLD.dispute_note) THEN
      -- A new amount asks the other again: the one exception.
      IF NOT (NEW.amount_cents IS DISTINCT FROM OLD.amount_cents
              AND NEW.state = 'new' AND NEW.dispute_note IS NULL
              AND NEW.to_receivable_id IS NOT DISTINCT FROM OLD.to_receivable_id
              AND NEW.to_repaid_cents = OLD.to_repaid_cents) THEN
        RAISE EXCEPTION 'only the one who owes a claim answers it'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    IF NEW.amount_cents IS DISTINCT FROM OLD.amount_cents
       AND (NEW.state <> 'new' OR NEW.dispute_note IS NOT NULL) THEN
      RAISE EXCEPTION 'a new amount is asked again'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "shared_claims_sides" BEFORE INSERT OR UPDATE ON "shared_claims"
  FOR EACH ROW EXECUTE FUNCTION shared_claims_sides();--> statement-breakpoint
-- The same amount on both sides: the receivable a side holds for a claim
-- has the claim's amount whenever that side writes either (checked at
-- commit, so the two can be written in any order). The other side follows
-- at its next read, in its own session.
CREATE FUNCTION shared_claims_amount_follows() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE me uuid := app_user_id();
  BEGIN
    IF TG_TABLE_NAME = 'shared_claims' THEN
      IF EXISTS (
        SELECT 1 FROM shared_claims c
          JOIN receivables r
            ON (r.id = c.from_receivable_id AND c.from_user_id = me)
            OR (r.id = c.to_receivable_id AND c.to_user_id = me)
         WHERE c.id = NEW.id AND r.amount_cents <> c.amount_cents) THEN
        RAISE EXCEPTION 'a shared claim and its share have the same amount'
          USING ERRCODE = 'check_violation';
      END IF;
    ELSIF EXISTS (
        SELECT 1 FROM receivables r
          JOIN shared_claims c
            ON c.from_receivable_id = r.id OR c.to_receivable_id = r.id
         WHERE r.id = NEW.id AND r.amount_cents <> c.amount_cents) THEN
      RAISE EXCEPTION 'a shared claim and its share have the same amount'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
  END
$$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "shared_claims_amount_follows" AFTER INSERT OR UPDATE ON "shared_claims"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION shared_claims_amount_follows();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "receivables_amount_follows_claim" AFTER UPDATE OF "amount_cents" ON "receivables"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION shared_claims_amount_follows();
