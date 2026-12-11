-- #940: an envelope's estimate, line by line (a trip: huts, car, food…), and
-- the margin added to it. Optional: existing envelopes have no line and keep
-- the target typed by hand; the new column is null on every existing row.
--> statement-breakpoint
CREATE TABLE "envelope_budget_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"envelope_id" uuid NOT NULL,
	"label" text NOT NULL,
	"icon" varchar(40),
	"amount_cents" bigint NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "envelope_budget_lines_amount_range" CHECK ("envelope_budget_lines"."amount_cents" between 1 and 100000000000),
	CONSTRAINT "envelope_budget_lines_position" CHECK ("envelope_budget_lines"."position" >= 0)
);
--> statement-breakpoint
ALTER TABLE "envelopes" ADD COLUMN "estimate_margin_bp" integer;--> statement-breakpoint
ALTER TABLE "envelope_budget_lines" ADD CONSTRAINT "envelope_budget_lines_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envelope_budget_lines" ADD CONSTRAINT "envelope_budget_lines_envelope_id_envelopes_id_fk" FOREIGN KEY ("envelope_id") REFERENCES "public"."envelopes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "envelope_budget_lines_envelope_id_index" ON "envelope_budget_lines" USING btree ("envelope_id");--> statement-breakpoint
ALTER TABLE "envelopes" ADD CONSTRAINT "envelopes_estimate_margin_range" CHECK ("envelopes"."estimate_margin_bp" is null or "envelopes"."estimate_margin_bp" between 1 and 10000);;--> statement-breakpoint
-- #940: a line names an envelope of its own owner.
ALTER TABLE "envelope_budget_lines" ADD CONSTRAINT "envelope_budget_lines_envelope_id_owner_fk" FOREIGN KEY ("envelope_id", "user_id") REFERENCES "envelopes" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
-- #940: a label is at most 60 characters, and stored under the user's key.
ALTER TABLE "envelope_budget_lines" ADD CONSTRAINT "envelope_budget_lines_label_length" CHECK ("label" LIKE 'ut:v1:%' OR char_length("label") <= 60);--> statement-breakpoint
CREATE TRIGGER "envelope_budget_lines_user_text" BEFORE INSERT OR UPDATE OF "label" ON "envelope_budget_lines" FOR EACH ROW EXECUTE FUNCTION refuse_clear_user_text('label');--> statement-breakpoint
CREATE TRIGGER "envelope_budget_lines_set_updated_at" BEFORE UPDATE ON "envelope_budget_lines" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Private rows (ADR 0009): each user reads and writes only their own.
ALTER TABLE "envelope_budget_lines" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "envelope_budget_lines" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "envelope_budget_lines_owner" ON "envelope_budget_lines" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
CREATE TRIGGER "envelope_budget_lines_not_for_admins" AFTER INSERT ON "envelope_budget_lines" REFERENCING NEW TABLE AS added
  FOR EACH STATEMENT EXECUTE FUNCTION private_rows_not_for_admins();--> statement-breakpoint
-- #940: while an envelope has budget lines, its target is their sum plus its
-- margin (rounded to the cent), whatever writes the envelope.
CREATE FUNCTION envelopes_target_follows_lines() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE
    total bigint;
  BEGIN
    SELECT sum(amount_cents) INTO total FROM envelope_budget_lines WHERE envelope_id = NEW.id;
    IF total IS NOT NULL THEN
      NEW.target_cents := total + round(total * coalesce(NEW.estimate_margin_bp, 0) / 10000.0)::bigint;
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "envelopes_target_follows_lines" BEFORE UPDATE OF "target_cents", "estimate_margin_bp" ON "envelopes"
  FOR EACH ROW EXECUTE FUNCTION envelopes_target_follows_lines();--> statement-breakpoint
-- #940: a line added, changed or removed sets its envelope's target again.
CREATE FUNCTION envelope_budget_lines_set_target() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF TG_OP <> 'INSERT' THEN
      UPDATE envelopes SET target_cents = target_cents WHERE id = OLD.envelope_id;
    END IF;
    IF TG_OP <> 'DELETE' AND (TG_OP = 'INSERT' OR NEW.envelope_id <> OLD.envelope_id OR NEW.amount_cents <> OLD.amount_cents) THEN
      UPDATE envelopes SET target_cents = coalesce(target_cents, 1) WHERE id = NEW.envelope_id;
    END IF;
    RETURN NULL;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "envelope_budget_lines_set_target" AFTER INSERT OR UPDATE OF "amount_cents", "envelope_id" OR DELETE ON "envelope_budget_lines"
  FOR EACH ROW EXECUTE FUNCTION envelope_budget_lines_set_target();
