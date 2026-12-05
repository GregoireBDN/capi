CREATE TYPE "public"."friend_notice_kind" AS ENUM('link_requested', 'link_accepted', 'invitation_accepted', 'shared_expense_added', 'shared_expense_disputed', 'friend_repaid', 'shared_budget_invited', 'shared_budget_joined', 'shared_budget_left');--> statement-breakpoint
CREATE TABLE "friend_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"kind" "friend_notice_kind" NOT NULL,
	"from_user_id" uuid DEFAULT app_user_id() NOT NULL,
	"to_user_id" uuid NOT NULL,
	"link_id" uuid,
	"claim_id" uuid,
	"budget_id" uuid,
	"notified_at" timestamp with time zone,
	CONSTRAINT "friend_notices_two_people" CHECK ("friend_notices"."to_user_id" <> "friend_notices"."from_user_id"),
	CONSTRAINT "friend_notices_subject" CHECK (case
        when "friend_notices"."kind" in ('link_requested', 'link_accepted', 'invitation_accepted')
          then "friend_notices"."link_id" is not null and "friend_notices"."claim_id" is null and "friend_notices"."budget_id" is null
        when "friend_notices"."kind" in ('shared_expense_added', 'shared_expense_disputed', 'friend_repaid')
          then "friend_notices"."link_id" is not null and "friend_notices"."claim_id" is not null and "friend_notices"."budget_id" is null
        else "friend_notices"."link_id" is null and "friend_notices"."claim_id" is null and "friend_notices"."budget_id" is not null
      end)
);
--> statement-breakpoint
ALTER TABLE "friend_notices" ADD CONSTRAINT "friend_notices_from_user_id_users_id_fk" FOREIGN KEY ("from_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_notices" ADD CONSTRAINT "friend_notices_to_user_id_users_id_fk" FOREIGN KEY ("to_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_notices" ADD CONSTRAINT "friend_notices_link_id_contact_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."contact_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_notices" ADD CONSTRAINT "friend_notices_claim_id_shared_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."shared_claims"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_notices" ADD CONSTRAINT "friend_notices_budget_id_shared_budgets_id_fk" FOREIGN KEY ("budget_id") REFERENCES "public"."shared_budgets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "friend_notices_to_user_id_notified_at_index" ON "friend_notices" USING btree ("to_user_id","notified_at");--> statement-breakpoint
CREATE INDEX "friend_notices_link_id_index" ON "friend_notices" USING btree ("link_id");--> statement-breakpoint
CREATE INDEX "friend_notices_claim_id_index" ON "friend_notices" USING btree ("claim_id");--> statement-breakpoint
CREATE INDEX "friend_notices_budget_id_index" ON "friend_notices" USING btree ("budget_id");--> statement-breakpoint
CREATE TRIGGER "friend_notices_set_updated_at" BEFORE UPDATE ON "friend_notices" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
ALTER TABLE "friend_notices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "friend_notices" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Read by its two members only (#580).
CREATE POLICY "friend_notices_members" ON "friend_notices"
  USING ("from_user_id" = (SELECT app_user_id()) OR "to_user_id" = (SELECT app_user_id()))
  WITH CHECK ("from_user_id" = (SELECT app_user_id()) OR "to_user_id" = (SELECT app_user_id()));--> statement-breakpoint
-- The one who acted writes the notice, about something the two of them
-- share (their link, a claim on it, their shared budget); the one told only
-- marks it told, once; nothing else changes. A notice still waiting for the
-- same thing is not written twice (the insert is skipped).
CREATE FUNCTION friend_notices_sides() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE me uuid := app_user_id();
  BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.from_user_id IS DISTINCT FROM me OR NEW.notified_at IS NOT NULL THEN
        RAISE EXCEPTION 'a friend notice is written by the one who acted'
          USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.link_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM contact_links l
         WHERE l.id = NEW.link_id
           AND ((l.from_user_id = NEW.from_user_id AND (l.to_user_id = NEW.to_user_id
                  OR (l.to_user_id IS NULL AND l.to_email = (SELECT lower(u.email) FROM users u WHERE u.id = NEW.to_user_id))))
             OR (l.from_user_id = NEW.to_user_id AND (l.to_user_id = NEW.from_user_id
                  OR (l.to_user_id IS NULL AND l.to_email = (SELECT lower(u.email) FROM users u WHERE u.id = NEW.from_user_id)))))) THEN
        RAISE EXCEPTION 'a friend notice joins the two people of a link'
          USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.claim_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM shared_claims c
         WHERE c.id = NEW.claim_id AND c.link_id = NEW.link_id
           AND ((c.from_user_id = NEW.from_user_id AND c.to_user_id = NEW.to_user_id)
             OR (c.from_user_id = NEW.to_user_id AND c.to_user_id = NEW.from_user_id))) THEN
        RAISE EXCEPTION 'a friend notice names a claim of the two'
          USING ERRCODE = 'check_violation';
      END IF;
      -- The one told is in the budget (the one who left no longer is).
      IF NEW.budget_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM shared_budgets b
         WHERE b.id = NEW.budget_id
           AND NEW.to_user_id IN (b.first_user_id, b.second_user_id)) THEN
        RAISE EXCEPTION 'a friend notice tells a member of the budget'
          USING ERRCODE = 'check_violation';
      END IF;
      IF EXISTS (
        SELECT 1 FROM friend_notices n
         WHERE n.to_user_id = NEW.to_user_id AND n.from_user_id = NEW.from_user_id
           AND n.kind = NEW.kind AND n.notified_at IS NULL
           AND n.link_id IS NOT DISTINCT FROM NEW.link_id
           AND n.claim_id IS NOT DISTINCT FROM NEW.claim_id
           AND n.budget_id IS NOT DISTINCT FROM NEW.budget_id) THEN
        RETURN NULL;
      END IF;
      NEW.created_at := now();
      RETURN NEW;
    END IF;
    IF NEW.kind IS DISTINCT FROM OLD.kind
       OR NEW.from_user_id IS DISTINCT FROM OLD.from_user_id
       OR NEW.to_user_id IS DISTINCT FROM OLD.to_user_id
       OR NEW.link_id IS DISTINCT FROM OLD.link_id
       OR NEW.claim_id IS DISTINCT FROM OLD.claim_id
       OR NEW.budget_id IS DISTINCT FROM OLD.budget_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'a friend notice never changes'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.notified_at IS DISTINCT FROM OLD.notified_at
       AND (me IS DISTINCT FROM NEW.to_user_id OR OLD.notified_at IS NOT NULL
            OR NEW.notified_at IS NULL) THEN
      RAISE EXCEPTION 'only the one told marks a friend notice told, once'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "friend_notices_sides" BEFORE INSERT OR UPDATE ON "friend_notices"
  FOR EACH ROW EXECUTE FUNCTION friend_notices_sides();--> statement-breakpoint
-- (In each, a deleted account's cascade tells nobody: its user is gone.)
-- A link asked tells the person asked when they already have an account
-- (active, not an admin); accepting it tells the one who asked.
CREATE FUNCTION contact_links_notify() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE me uuid := app_user_id(); asked uuid;
  BEGIN
    IF me IS NULL OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = me) THEN RETURN NULL; END IF;
    IF TG_OP = 'INSERT' THEN
      IF NEW.to_user_id IS NULL AND NEW.from_user_id = me THEN
        SELECT u.id INTO asked FROM users u
         WHERE lower(u.email) = NEW.to_email AND u.status = 'active' AND u.role <> 'admin'
           AND u.id <> me;
        IF asked IS NOT NULL THEN
          INSERT INTO friend_notices (kind, to_user_id, link_id)
            VALUES ('link_requested', asked, NEW.id);
        END IF;
      END IF;
    ELSIF OLD.accepted_at IS NULL AND NEW.accepted_at IS NOT NULL AND NEW.to_user_id = me THEN
      INSERT INTO friend_notices (kind, to_user_id, link_id)
        VALUES ('link_accepted', NEW.from_user_id, NEW.id);
    END IF;
    RETURN NULL;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "contact_links_notify" AFTER INSERT OR UPDATE OF "accepted_at" ON "contact_links"
  FOR EACH ROW EXECUTE FUNCTION contact_links_notify();--> statement-breakpoint
-- An expense to share tells the other side; so does contesting one; a
-- repayment the one who owes publishes tells the one it is owed to.
CREATE FUNCTION shared_claims_notify() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE me uuid := app_user_id(); other uuid;
  BEGIN
    IF me IS NULL OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = me) OR me NOT IN (NEW.from_user_id, NEW.to_user_id) THEN
      RETURN NULL;
    END IF;
    other := CASE WHEN me = NEW.from_user_id THEN NEW.to_user_id ELSE NEW.from_user_id END;
    IF TG_OP = 'INSERT' THEN
      INSERT INTO friend_notices (kind, to_user_id, link_id, claim_id)
        VALUES ('shared_expense_added', other, NEW.link_id, NEW.id);
      RETURN NULL;
    END IF;
    IF NEW.state = 'disputed' AND OLD.state <> 'disputed' THEN
      INSERT INTO friend_notices (kind, to_user_id, link_id, claim_id)
        VALUES ('shared_expense_disputed', other, NEW.link_id, NEW.id);
    END IF;
    IF NEW.to_repaid_cents > OLD.to_repaid_cents AND me = NEW.to_user_id THEN
      INSERT INTO friend_notices (kind, to_user_id, link_id, claim_id)
        VALUES ('friend_repaid', other, NEW.link_id, NEW.id);
    END IF;
    RETURN NULL;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "shared_claims_notify" AFTER INSERT OR UPDATE OF "state", "to_repaid_cents" ON "shared_claims"
  FOR EACH ROW EXECUTE FUNCTION shared_claims_notify();--> statement-breakpoint
-- A shared budget offered tells the one invited; joining it tells the one
-- who made it; leaving it tells the one who stays.
CREATE FUNCTION shared_budgets_notify() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE me uuid := app_user_id();
  BEGIN
    IF me IS NULL OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = me) THEN RETURN NULL; END IF;
    IF TG_OP = 'INSERT' THEN
      IF NEW.first_user_id = me AND NEW.second_user_id IS NOT NULL THEN
        INSERT INTO friend_notices (kind, to_user_id, budget_id)
          VALUES ('shared_budget_invited', NEW.second_user_id, NEW.id);
      END IF;
      RETURN NULL;
    END IF;
    IF OLD.joined_at IS NULL AND NEW.joined_at IS NOT NULL
       AND NEW.second_user_id = me AND NEW.first_user_id IS NOT NULL THEN
      INSERT INTO friend_notices (kind, to_user_id, budget_id)
        VALUES ('shared_budget_joined', NEW.first_user_id, NEW.id);
    END IF;
    IF OLD.joined_at IS NOT NULL AND OLD.first_user_id = me AND NEW.first_user_id IS NULL
       AND NEW.second_user_id IS NOT NULL THEN
      INSERT INTO friend_notices (kind, to_user_id, budget_id)
        VALUES ('shared_budget_left', NEW.second_user_id, NEW.id);
    ELSIF OLD.joined_at IS NOT NULL AND OLD.second_user_id = me AND NEW.second_user_id IS NULL
       AND NEW.first_user_id IS NOT NULL THEN
      INSERT INTO friend_notices (kind, to_user_id, budget_id)
        VALUES ('shared_budget_left', NEW.first_user_id, NEW.id);
    END IF;
    RETURN NULL;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "shared_budgets_notify" AFTER INSERT OR UPDATE OF "joined_at", "first_user_id", "second_user_id" ON "shared_budgets"
  FOR EACH ROW EXECUTE FUNCTION shared_budgets_notify();
