CREATE TABLE "repayment_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"link_id" uuid NOT NULL,
	"from_user_id" uuid DEFAULT app_user_id() NOT NULL,
	"to_user_id" uuid NOT NULL,
	"claim_ids" uuid[] NOT NULL,
	"notified_at" timestamp with time zone,
	CONSTRAINT "repayment_requests_two_people" CHECK ("repayment_requests"."to_user_id" <> "repayment_requests"."from_user_id"),
	CONSTRAINT "repayment_requests_some_claims" CHECK (cardinality("repayment_requests"."claim_ids") between 1 and 100)
);
--> statement-breakpoint
ALTER TABLE "repayment_requests" ADD CONSTRAINT "repayment_requests_link_id_contact_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."contact_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repayment_requests" ADD CONSTRAINT "repayment_requests_from_user_id_users_id_fk" FOREIGN KEY ("from_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repayment_requests" ADD CONSTRAINT "repayment_requests_to_user_id_users_id_fk" FOREIGN KEY ("to_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "repayment_requests_link_id_created_at_index" ON "repayment_requests" USING btree ("link_id","created_at");--> statement-breakpoint
CREATE INDEX "repayment_requests_to_user_id_index" ON "repayment_requests" USING btree ("to_user_id");--> statement-breakpoint
CREATE TRIGGER "repayment_requests_set_updated_at" BEFORE UPDATE ON "repayment_requests" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
ALTER TABLE "repayment_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "repayment_requests" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Read by its two members only (#580).
CREATE POLICY "repayment_requests_members" ON "repayment_requests"
  USING ("from_user_id" = (SELECT app_user_id()) OR "to_user_id" = (SELECT app_user_id()))
  WITH CHECK ("from_user_id" = (SELECT app_user_id()) OR "to_user_id" = (SELECT app_user_id()));--> statement-breakpoint
-- The one it is owed to asks, on an accepted link of the two, for open
-- claims of theirs on that link that the other owes and did not contest,
-- at most once every 7 days per link and asker; the one asked only marks
-- it told, once; nothing else changes. A claim is open while what was
-- let go and the larger of the two sides' repayments leave some of it.
CREATE FUNCTION repayment_requests_sides() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE me uuid := app_user_id();
  BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.from_user_id IS DISTINCT FROM me OR NEW.notified_at IS NOT NULL THEN
        RAISE EXCEPTION 'a repayment request is made by the one it is owed to'
          USING ERRCODE = 'check_violation';
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM contact_links l
         WHERE l.id = NEW.link_id AND l.accepted_at IS NOT NULL
           AND ((l.from_user_id = NEW.from_user_id AND l.to_user_id = NEW.to_user_id)
             OR (l.to_user_id = NEW.from_user_id AND l.from_user_id = NEW.to_user_id))) THEN
        RAISE EXCEPTION 'a repayment request joins the two members of an accepted link'
          USING ERRCODE = 'check_violation';
      END IF;
      IF EXISTS (
        SELECT 1 FROM unnest(NEW.claim_ids) AS asked(id)
         WHERE NOT EXISTS (
           SELECT 1 FROM shared_claims c
            WHERE c.id = asked.id AND c.link_id = NEW.link_id
              AND c.from_user_id = NEW.from_user_id AND c.to_user_id = NEW.to_user_id
              AND c.state <> 'disputed'
              AND c.from_forgiven_cents + greatest(c.from_repaid_cents, c.to_repaid_cents) < c.amount_cents)) THEN
        RAISE EXCEPTION 'a repayment request lists open claims owed to the one asking'
          USING ERRCODE = 'check_violation';
      END IF;
      NEW.created_at := now();
      PERFORM pg_advisory_xact_lock(hashtext('repayment_requests:' || NEW.link_id::text));
      IF EXISTS (
        SELECT 1 FROM repayment_requests r
         WHERE r.link_id = NEW.link_id AND r.from_user_id = NEW.from_user_id
           AND r.created_at > now() - interval '7 days') THEN
        RAISE EXCEPTION 'one repayment request every 7 days'
          USING ERRCODE = 'check_violation';
      END IF;
      RETURN NEW;
    END IF;
    IF NEW.link_id IS DISTINCT FROM OLD.link_id
       OR NEW.from_user_id IS DISTINCT FROM OLD.from_user_id
       OR NEW.to_user_id IS DISTINCT FROM OLD.to_user_id
       OR NEW.claim_ids IS DISTINCT FROM OLD.claim_ids
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'a repayment request never changes'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.notified_at IS DISTINCT FROM OLD.notified_at
       AND (me IS DISTINCT FROM NEW.to_user_id OR OLD.notified_at IS NOT NULL
            OR NEW.notified_at IS NULL) THEN
      RAISE EXCEPTION 'only the one asked marks a repayment request told, once'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "repayment_requests_sides" BEFORE INSERT OR UPDATE ON "repayment_requests"
  FOR EACH ROW EXECUTE FUNCTION repayment_requests_sides();
