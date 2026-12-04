CREATE TABLE "shared_budget_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid DEFAULT app_user_id() NOT NULL,
	"budget_id" uuid NOT NULL,
	"line_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"share_detail" boolean DEFAULT false NOT NULL,
	CONSTRAINT "shared_budget_categories_one_line" UNIQUE("user_id","budget_id","category_id")
);
--> statement-breakpoint
CREATE TABLE "shared_budget_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"budget_id" uuid NOT NULL,
	"name" varchar(40) NOT NULL,
	"icon" varchar(40),
	"color" varchar(16),
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "shared_budget_lines_id_budget_unique" UNIQUE("id","budget_id"),
	CONSTRAINT "shared_budget_lines_name_not_blank" CHECK (length(trim("shared_budget_lines"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "shared_budget_months" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"budget_id" uuid NOT NULL,
	"member_user_id" uuid DEFAULT app_user_id() NOT NULL,
	"month" date NOT NULL,
	"status" varchar(8) NOT NULL,
	"data_until" date,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shared_budget_months_id_budget_unique" UNIQUE("id","budget_id"),
	CONSTRAINT "shared_budget_months_first_of_month" CHECK (extract(day from "shared_budget_months"."month") = 1),
	CONSTRAINT "shared_budget_months_status" CHECK ("shared_budget_months"."status" in ('complete', 'partial', 'empty') and ("shared_budget_months"."status" = 'partial') = ("shared_budget_months"."data_until" is not null))
);
--> statement-breakpoint
CREATE TABLE "shared_budget_spending" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"budget_id" uuid NOT NULL,
	"month_id" uuid NOT NULL,
	"line_id" uuid NOT NULL,
	"booked_on" date NOT NULL,
	"amount_cents" bigint NOT NULL,
	"label" varchar(80)
);
--> statement-breakpoint
CREATE TABLE "shared_budget_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"budget_id" uuid NOT NULL,
	"line_id" uuid NOT NULL,
	"effective_from" date NOT NULL,
	"monthly_target_cents" integer,
	CONSTRAINT "shared_budget_targets_line_month_unique" UNIQUE("line_id","effective_from"),
	CONSTRAINT "shared_budget_targets_first_of_month" CHECK (extract(day from "shared_budget_targets"."effective_from") = 1),
	CONSTRAINT "shared_budget_targets_positive" CHECK ("shared_budget_targets"."monthly_target_cents" is null or "shared_budget_targets"."monthly_target_cents" > 0)
);
--> statement-breakpoint
CREATE TABLE "shared_budgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"first_user_id" uuid DEFAULT app_user_id(),
	"first_contact_id" uuid,
	"second_user_id" uuid,
	"second_contact_id" uuid,
	"joined_at" timestamp with time zone,
	CONSTRAINT "shared_budgets_two_people" CHECK ("shared_budgets"."first_user_id" is null or "shared_budgets"."second_user_id" is null or "shared_budgets"."first_user_id" <> "shared_budgets"."second_user_id"),
	CONSTRAINT "shared_budgets_joined_with_contact" CHECK ("shared_budgets"."second_contact_id" is null or "shared_budgets"."joined_at" is not null)
);
--> statement-breakpoint
ALTER TABLE "shared_budget_categories" ADD CONSTRAINT "shared_budget_categories_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_budget_lines" ADD CONSTRAINT "shared_budget_lines_budget_id_shared_budgets_id_fk" FOREIGN KEY ("budget_id") REFERENCES "public"."shared_budgets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_budget_months" ADD CONSTRAINT "shared_budget_months_budget_id_shared_budgets_id_fk" FOREIGN KEY ("budget_id") REFERENCES "public"."shared_budgets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_budget_months" ADD CONSTRAINT "shared_budget_months_member_user_id_users_id_fk" FOREIGN KEY ("member_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_budgets" ADD CONSTRAINT "shared_budgets_first_user_id_users_id_fk" FOREIGN KEY ("first_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_budgets" ADD CONSTRAINT "shared_budgets_second_user_id_users_id_fk" FOREIGN KEY ("second_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shared_budget_categories_line_id_index" ON "shared_budget_categories" USING btree ("line_id");--> statement-breakpoint
CREATE INDEX "shared_budget_lines_budget_id_index" ON "shared_budget_lines" USING btree ("budget_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shared_budget_months_member_month_unique" ON "shared_budget_months" USING btree ("budget_id","member_user_id","month");--> statement-breakpoint
CREATE INDEX "shared_budget_spending_month_id_index" ON "shared_budget_spending" USING btree ("month_id");--> statement-breakpoint
CREATE INDEX "shared_budget_spending_line_id_index" ON "shared_budget_spending" USING btree ("line_id");--> statement-breakpoint
CREATE INDEX "shared_budget_targets_budget_id_index" ON "shared_budget_targets" USING btree ("budget_id");--> statement-breakpoint
CREATE INDEX "shared_budgets_first_user_id_index" ON "shared_budgets" USING btree ("first_user_id");--> statement-breakpoint
CREATE INDEX "shared_budgets_second_user_id_index" ON "shared_budgets" USING btree ("second_user_id");--> statement-breakpoint
-- #562, ADR 0009 § 5: a budget two linked users share. `shared_budgets`,
-- its lines, targets, months and spending are SHARED tables: no `user_id`,
-- read by the budget's two members only; each member writes the spending
-- of their own month from their own session. Which categories fill a line
-- is each member's own (private) choice.
--
-- Each side names only its own contact.
ALTER TABLE "shared_budgets" ADD CONSTRAINT "shared_budgets_first_contact_owner_fk" FOREIGN KEY ("first_contact_id", "first_user_id") REFERENCES "contacts" ("id", "user_id") ON DELETE SET NULL ("first_contact_id");--> statement-breakpoint
ALTER TABLE "shared_budgets" ADD CONSTRAINT "shared_budgets_second_contact_owner_fk" FOREIGN KEY ("second_contact_id", "second_user_id") REFERENCES "contacts" ("id", "user_id") ON DELETE SET NULL ("second_contact_id");--> statement-breakpoint
-- One budget per pair of people while both are in it.
CREATE UNIQUE INDEX "shared_budgets_one_per_pair" ON "shared_budgets" (least("first_user_id", "second_user_id"), greatest("first_user_id", "second_user_id")) WHERE "first_user_id" IS NOT NULL AND "second_user_id" IS NOT NULL;--> statement-breakpoint
-- A target, a month's spending and a mapping stay within their budget.
ALTER TABLE "shared_budget_targets" ADD CONSTRAINT "shared_budget_targets_line_fk" FOREIGN KEY ("line_id", "budget_id") REFERENCES "shared_budget_lines" ("id", "budget_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "shared_budget_spending" ADD CONSTRAINT "shared_budget_spending_line_fk" FOREIGN KEY ("line_id", "budget_id") REFERENCES "shared_budget_lines" ("id", "budget_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "shared_budget_spending" ADD CONSTRAINT "shared_budget_spending_month_fk" FOREIGN KEY ("month_id", "budget_id") REFERENCES "shared_budget_months" ("id", "budget_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "shared_budget_categories" ADD CONSTRAINT "shared_budget_categories_line_fk" FOREIGN KEY ("line_id", "budget_id") REFERENCES "shared_budget_lines" ("id", "budget_id") ON DELETE CASCADE;--> statement-breakpoint
-- A mapping uses only the member's own categories.
ALTER TABLE "shared_budget_categories" ADD CONSTRAINT "shared_budget_categories_category_owner_fk" FOREIGN KEY ("category_id", "user_id") REFERENCES "categories" ("id", "user_id") ON DELETE CASCADE;--> statement-breakpoint
CREATE TRIGGER "shared_budgets_set_updated_at" BEFORE UPDATE ON "shared_budgets" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "shared_budget_lines_set_updated_at" BEFORE UPDATE ON "shared_budget_lines" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "shared_budget_targets_set_updated_at" BEFORE UPDATE ON "shared_budget_targets" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "shared_budget_categories_set_updated_at" BEFORE UPDATE ON "shared_budget_categories" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "shared_budget_months_set_updated_at" BEFORE UPDATE ON "shared_budget_months" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER "shared_budget_spending_set_updated_at" BEFORE UPDATE ON "shared_budget_spending" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Whether the signed-in user is in a shared budget (row-level security of
-- every shared budget table; reads `shared_budgets` under its own policy).
CREATE FUNCTION app_shared_budget_member(budget uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM shared_budgets b
     WHERE b.id = budget
       AND (b.first_user_id = app_user_id() OR b.second_user_id = app_user_id()))
$$;--> statement-breakpoint
ALTER TABLE "shared_budgets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "shared_budgets" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Read by its two members. A member who leaves writes a row without them
-- (`shared_budgets_sides` lets each side clear only its own), seen by them
-- for that statement only through `app.leaving_shared_budget`, which the
-- API sets like `app.user_id`; a row nobody is left in is deleted at once
-- by `shared_budgets_nobody_left`.
CREATE POLICY "shared_budgets_members" ON "shared_budgets"
  USING ("first_user_id" = (SELECT app_user_id()) OR "second_user_id" = (SELECT app_user_id())
         OR "id" = (SELECT nullif(current_setting('app.leaving_shared_budget', true), '')::uuid)
         OR ("first_user_id" IS NULL AND "second_user_id" IS NULL))
  WITH CHECK ("first_user_id" = (SELECT app_user_id()) OR "second_user_id" = (SELECT app_user_id())
              OR "first_user_id" IS NULL OR "second_user_id" IS NULL);--> statement-breakpoint
ALTER TABLE "shared_budget_lines" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "shared_budget_lines" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "shared_budget_lines_members" ON "shared_budget_lines"
  USING (app_shared_budget_member("budget_id")) WITH CHECK (app_shared_budget_member("budget_id"));--> statement-breakpoint
ALTER TABLE "shared_budget_targets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "shared_budget_targets" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "shared_budget_targets_members" ON "shared_budget_targets"
  USING (app_shared_budget_member("budget_id")) WITH CHECK (app_shared_budget_member("budget_id"));--> statement-breakpoint
ALTER TABLE "shared_budget_months" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "shared_budget_months" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Read by both members; written only by the member whose month it is.
CREATE POLICY "shared_budget_months_members" ON "shared_budget_months"
  USING (app_shared_budget_member("budget_id"))
  WITH CHECK ("member_user_id" = (SELECT app_user_id()) AND app_shared_budget_member("budget_id"));--> statement-breakpoint
ALTER TABLE "shared_budget_spending" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "shared_budget_spending" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "shared_budget_spending_members" ON "shared_budget_spending"
  USING (app_shared_budget_member("budget_id"))
  WITH CHECK (EXISTS (SELECT 1 FROM shared_budget_months m
                       WHERE m.id = "month_id" AND m.member_user_id = (SELECT app_user_id())));--> statement-breakpoint
ALTER TABLE "shared_budget_categories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "shared_budget_categories" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "shared_budget_categories_owner" ON "shared_budget_categories" USING ("user_id" = (SELECT app_user_id())) WITH CHECK ("user_id" = (SELECT app_user_id()));--> statement-breakpoint
-- Each side writes its own columns. The first creates it for someone they
-- are linked to (#561) and names their own contact; only the second joins,
-- once, with their own contact; each side leaves by clearing its own side
-- (or the database does, when the account or contact goes).
CREATE FUNCTION shared_budgets_sides() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE me uuid := app_user_id();
  BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.first_user_id IS DISTINCT FROM me OR NEW.second_user_id IS NULL
         OR NEW.joined_at IS NOT NULL OR NEW.second_contact_id IS NOT NULL THEN
        RAISE EXCEPTION 'a shared budget is created by the first, then joined'
          USING ERRCODE = 'check_violation';
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM contact_links l
         WHERE l.accepted_at IS NOT NULL
           AND ((l.from_user_id = me AND l.to_user_id = NEW.second_user_id)
             OR (l.to_user_id = me AND l.from_user_id = NEW.second_user_id))) THEN
        RAISE EXCEPTION 'a shared budget joins two linked people'
          USING ERRCODE = 'check_violation';
      END IF;
      RETURN NEW;
    END IF;
    -- A side only ever goes (leaving, or a deleted account).
    IF (NEW.first_user_id IS NOT NULL AND NEW.first_user_id IS DISTINCT FROM OLD.first_user_id)
       OR (NEW.second_user_id IS NOT NULL AND NEW.second_user_id IS DISTINCT FROM OLD.second_user_id) THEN
      RAISE EXCEPTION 'the people of a shared budget never change'
        USING ERRCODE = 'check_violation';
    END IF;
    IF (NEW.first_user_id IS DISTINCT FROM OLD.first_user_id
        OR (NEW.first_contact_id IS DISTINCT FROM OLD.first_contact_id AND NEW.first_contact_id IS NOT NULL))
       AND OLD.first_user_id IS DISTINCT FROM me
       AND EXISTS (SELECT 1 FROM users WHERE id = OLD.first_user_id) THEN
      RAISE EXCEPTION 'each side of a shared budget writes its own columns'
        USING ERRCODE = 'check_violation';
    END IF;
    IF (NEW.second_user_id IS DISTINCT FROM OLD.second_user_id
        OR (NEW.second_contact_id IS DISTINCT FROM OLD.second_contact_id AND NEW.second_contact_id IS NOT NULL)
        OR NEW.joined_at IS DISTINCT FROM OLD.joined_at)
       AND OLD.second_user_id IS DISTINCT FROM me
       AND EXISTS (SELECT 1 FROM users WHERE id = OLD.second_user_id) THEN
      RAISE EXCEPTION 'only the second joins a shared budget'
        USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.joined_at IS NOT NULL AND NEW.joined_at IS DISTINCT FROM OLD.joined_at THEN
      RAISE EXCEPTION 'a shared budget is joined once'
        USING ERRCODE = 'check_violation';
    END IF;
    -- A side that leaves takes its contact along.
    IF NEW.first_user_id IS NULL THEN NEW.first_contact_id := NULL; END IF;
    IF NEW.second_user_id IS NULL THEN NEW.second_contact_id := NULL; END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "shared_budgets_sides" BEFORE INSERT OR UPDATE ON "shared_budgets"
  FOR EACH ROW EXECUTE FUNCTION shared_budgets_sides();--> statement-breakpoint
-- Nobody left: the budget goes with its lines and history.
CREATE FUNCTION shared_budgets_nobody_left() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF NEW.first_user_id IS NULL AND NEW.second_user_id IS NULL THEN
      DELETE FROM shared_budgets WHERE id = NEW.id;
    END IF;
    RETURN NULL;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "shared_budgets_nobody_left" AFTER UPDATE ON "shared_budgets"
  FOR EACH ROW EXECUTE FUNCTION shared_budgets_nobody_left();--> statement-breakpoint
-- A budget's lines, targets and months stay in their budget; a member's
-- month and spending are written by that member only (a cascade from the
-- budget or the line still removes them).
CREATE FUNCTION shared_budget_rows_stay() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF TG_OP = 'UPDATE' AND NEW.budget_id IS DISTINCT FROM OLD.budget_id THEN
      RAISE EXCEPTION 'a shared budget row stays in its budget'
        USING ERRCODE = 'check_violation';
    END IF;
    IF TG_TABLE_NAME = 'shared_budget_months' AND pg_trigger_depth() = 1
       AND (CASE WHEN TG_OP = 'DELETE' THEN OLD.member_user_id ELSE NEW.member_user_id END)
           IS DISTINCT FROM app_user_id()
       AND EXISTS (SELECT 1 FROM shared_budgets b WHERE b.id =
           (CASE WHEN TG_OP = 'DELETE' THEN OLD.budget_id ELSE NEW.budget_id END)) THEN
      RAISE EXCEPTION 'each member writes their own month'
        USING ERRCODE = 'check_violation';
    END IF;
    IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'shared_budget_months'
       AND NEW.member_user_id IS DISTINCT FROM OLD.member_user_id THEN
      RAISE EXCEPTION 'a month stays its member''s'
        USING ERRCODE = 'check_violation';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "shared_budget_lines_stay" BEFORE UPDATE ON "shared_budget_lines"
  FOR EACH ROW EXECUTE FUNCTION shared_budget_rows_stay();--> statement-breakpoint
CREATE TRIGGER "shared_budget_targets_stay" BEFORE UPDATE ON "shared_budget_targets"
  FOR EACH ROW EXECUTE FUNCTION shared_budget_rows_stay();--> statement-breakpoint
CREATE TRIGGER "shared_budget_months_stay" BEFORE INSERT OR UPDATE OR DELETE ON "shared_budget_months"
  FOR EACH ROW EXECUTE FUNCTION shared_budget_rows_stay();--> statement-breakpoint
-- A member's spending is theirs: written and removed by them only.
CREATE FUNCTION shared_budget_spending_own() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE row_month uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.month_id ELSE NEW.month_id END;
  BEGIN
    IF TG_OP = 'UPDATE' AND (NEW.month_id IS DISTINCT FROM OLD.month_id
                             OR NEW.budget_id IS DISTINCT FROM OLD.budget_id) THEN
      RAISE EXCEPTION 'spending stays in its month'
        USING ERRCODE = 'check_violation';
    END IF;
    IF pg_trigger_depth() = 1 AND EXISTS (
         SELECT 1 FROM shared_budget_months m
          WHERE m.id = row_month AND m.member_user_id IS DISTINCT FROM app_user_id()) THEN
      RAISE EXCEPTION 'each member writes their own spending'
        USING ERRCODE = 'check_violation';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "shared_budget_spending_own" BEFORE INSERT OR UPDATE OR DELETE ON "shared_budget_spending"
  FOR EACH ROW EXECUTE FUNCTION shared_budget_spending_own();--> statement-breakpoint
-- A member maps only into a budget they are in, and only expense categories.
CREATE FUNCTION shared_budget_categories_member() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF NOT EXISTS (
      SELECT 1 FROM shared_budgets b
       WHERE b.id = NEW.budget_id
         AND (b.first_user_id = NEW.user_id OR b.second_user_id = NEW.user_id)) THEN
      RAISE EXCEPTION 'a member maps their categories into their own shared budget'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM categories c WHERE c.id = NEW.category_id AND c.kind = 'expense') THEN
      RAISE EXCEPTION 'a shared budget line is filled by expense categories'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "shared_budget_categories_member" BEFORE INSERT OR UPDATE ON "shared_budget_categories"
  FOR EACH ROW EXECUTE FUNCTION shared_budget_categories_member();--> statement-breakpoint
-- Leaving a budget drops one's own mappings (private rows; the trigger runs
-- in the leaver's session, which owns them).
CREATE FUNCTION shared_budgets_left() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF OLD.first_user_id IS NOT NULL AND NEW.first_user_id IS NULL THEN
      DELETE FROM shared_budget_categories WHERE budget_id = NEW.id AND user_id = OLD.first_user_id;
    END IF;
    IF OLD.second_user_id IS NOT NULL AND NEW.second_user_id IS NULL THEN
      DELETE FROM shared_budget_categories WHERE budget_id = NEW.id AND user_id = OLD.second_user_id;
    END IF;
    RETURN NULL;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "shared_budgets_left" AFTER UPDATE ON "shared_budgets"
  FOR EACH ROW EXECUTE FUNCTION shared_budgets_left();--> statement-breakpoint
ALTER TABLE "shared_budget_categories" ADD CONSTRAINT "shared_budget_categories_budget_fk" FOREIGN KEY ("budget_id") REFERENCES "shared_budgets" ("id") ON DELETE CASCADE;
--> statement-breakpoint
-- While both are in it, a budget is never deleted: each leaves on their own
-- side and the history stays with whoever remains (a cascade still goes).
CREATE FUNCTION shared_budgets_kept() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF pg_trigger_depth() = 1 AND OLD.joined_at IS NOT NULL
       AND OLD.first_user_id IS NOT NULL AND OLD.second_user_id IS NOT NULL THEN
      RAISE EXCEPTION 'a shared budget both are in is left, not deleted'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "shared_budgets_kept" BEFORE DELETE ON "shared_budgets"
  FOR EACH ROW EXECUTE FUNCTION shared_budgets_kept();
