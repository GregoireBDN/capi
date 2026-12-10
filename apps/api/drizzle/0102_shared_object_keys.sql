CREATE TABLE "shared_object_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"link_id" uuid,
	"budget_id" uuid,
	"member_user_id" uuid NOT NULL,
	"public_key" varchar(64) NOT NULL,
	"wrapped_key" text NOT NULL,
	"swept_at" timestamp with time zone,
	CONSTRAINT "shared_object_keys_one_object" CHECK (("shared_object_keys"."link_id" is null) <> ("shared_object_keys"."budget_id" is null)),
	CONSTRAINT "shared_object_keys_wrapped" CHECK ("shared_object_keys"."wrapped_key" like 'sw:v1:%')
);
--> statement-breakpoint
ALTER TABLE "shared_claims" ALTER COLUMN "title" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "shared_budget_lines" ALTER COLUMN "name" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "shared_budget_spending" ALTER COLUMN "label" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "shared_object_keys" ADD CONSTRAINT "shared_object_keys_link_id_contact_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."contact_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_object_keys" ADD CONSTRAINT "shared_object_keys_budget_id_shared_budgets_id_fk" FOREIGN KEY ("budget_id") REFERENCES "public"."shared_budgets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_object_keys" ADD CONSTRAINT "shared_object_keys_member_user_id_users_id_fk" FOREIGN KEY ("member_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "shared_object_keys_link_member_unique" ON "shared_object_keys" USING btree ("link_id","member_user_id") WHERE "shared_object_keys"."link_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "shared_object_keys_budget_member_unique" ON "shared_object_keys" USING btree ("budget_id","member_user_id") WHERE "shared_object_keys"."budget_id" is not null;--> statement-breakpoint
CREATE INDEX "shared_object_keys_member_user_id_index" ON "shared_object_keys" USING btree ("member_user_id");--> statement-breakpoint
ALTER TABLE "shared_claims" ADD CONSTRAINT "shared_claims_title_length" CHECK ("shared_claims"."title" like 'sk:v1:%' or char_length("shared_claims"."title") <= 80);--> statement-breakpoint
ALTER TABLE "shared_budget_lines" ADD CONSTRAINT "shared_budget_lines_name_length" CHECK ("shared_budget_lines"."name" like 'sk:v1:%' or char_length("shared_budget_lines"."name") <= 40);--> statement-breakpoint
ALTER TABLE "shared_budget_spending" ADD CONSTRAINT "shared_budget_spending_label_length" CHECK ("shared_budget_spending"."label" is null or "shared_budget_spending"."label" like 'sk:v1:%' or char_length("shared_budget_spending"."label") <= 80);--> statement-breakpoint
CREATE TRIGGER "shared_object_keys_set_updated_at" BEFORE UPDATE ON "shared_object_keys" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- Whether the signed-in user is in a shared object: an accepted contact link
-- they are on, or a shared budget they are in (#750).
CREATE FUNCTION app_shared_object_member(link uuid, budget uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN link IS NOT NULL THEN EXISTS (
      SELECT 1 FROM contact_links l
       WHERE l.id = link AND l.accepted_at IS NOT NULL
         AND (l.from_user_id = app_user_id() OR l.to_user_id = app_user_id()))
    ELSE app_shared_budget_member(budget)
  END
$$;--> statement-breakpoint
ALTER TABLE "shared_object_keys" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "shared_object_keys" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Read and written by the object's members (each seals the key to the
-- other); a member still sees their own copy, to remove it when they leave.
CREATE POLICY "shared_object_keys_members" ON "shared_object_keys"
  USING ("member_user_id" = (SELECT app_user_id()) OR app_shared_object_member("link_id", "budget_id"))
  WITH CHECK (app_shared_object_member("link_id", "budget_id"));--> statement-breakpoint
-- A copy is sealed to a member of its object, for their current public key,
-- and stays theirs and its object's.
CREATE FUNCTION shared_object_keys_member() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF TG_OP = 'UPDATE' AND (NEW.link_id IS DISTINCT FROM OLD.link_id
        OR NEW.budget_id IS DISTINCT FROM OLD.budget_id
        OR NEW.member_user_id IS DISTINCT FROM OLD.member_user_id) THEN
      RAISE EXCEPTION 'a copy of a shared key stays its member''s'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NOT (
      (NEW.link_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM contact_links l
         WHERE l.id = NEW.link_id AND l.accepted_at IS NOT NULL
           AND NEW.member_user_id IN (l.from_user_id, l.to_user_id)))
      OR (NEW.budget_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM shared_budgets b
         WHERE b.id = NEW.budget_id
           AND (b.first_user_id = NEW.member_user_id OR b.second_user_id = NEW.member_user_id)))) THEN
      RAISE EXCEPTION 'a shared key is sealed to a member of its object'
        USING ERRCODE = 'check_violation';
    END IF;
    IF (TG_OP = 'INSERT' OR NEW.public_key IS DISTINCT FROM OLD.public_key
        OR NEW.wrapped_key IS DISTINCT FROM OLD.wrapped_key)
       AND NEW.public_key IS DISTINCT FROM (
         SELECT k.public_key FROM user_keys k WHERE k.user_id = NEW.member_user_id) THEN
      RAISE EXCEPTION 'a shared key is sealed to the member''s current public key'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "shared_object_keys_member" BEFORE INSERT OR UPDATE ON "shared_object_keys"
  FOR EACH ROW EXECUTE FUNCTION shared_object_keys_member();--> statement-breakpoint
-- Leaving a shared budget destroys the leaver's copy of its key (an
-- unlinked contact link or a deleted account takes its copies by cascade).
CREATE FUNCTION shared_object_keys_left() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF OLD.first_user_id IS NOT NULL AND NEW.first_user_id IS NULL THEN
      DELETE FROM shared_object_keys WHERE budget_id = NEW.id AND member_user_id = OLD.first_user_id;
    END IF;
    IF OLD.second_user_id IS NOT NULL AND NEW.second_user_id IS NULL THEN
      DELETE FROM shared_object_keys WHERE budget_id = NEW.id AND member_user_id = OLD.second_user_id;
    END IF;
    RETURN NULL;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "shared_object_keys_left" AFTER UPDATE OF "first_user_id", "second_user_id" ON "shared_budgets"
  FOR EACH ROW EXECUTE FUNCTION shared_object_keys_left();--> statement-breakpoint
-- A dispute's word is on the server's key (#569) until its link has a key.
ALTER TABLE "shared_claims" DROP CONSTRAINT "shared_claims_dispute_note_encrypted";--> statement-breakpoint
ALTER TABLE "shared_claims" ADD CONSTRAINT "shared_claims_dispute_note_encrypted" CHECK ("dispute_note" IS NULL OR "dispute_note" LIKE 'enc:v1:%' OR "dispute_note" LIKE 'sk:v1:%') NOT VALID;--> statement-breakpoint
-- Once a shared object has a key, its text columns take only values under
-- that object's key (`sk:v1:<object id>:`), whoever writes; before, never
-- one. TG_ARGV[0] names the object's column, the others the text columns.
-- A value left as it was by an update is not checked (the other member
-- moves theirs at their next request).
CREATE FUNCTION refuse_clear_shared_text() RETURNS trigger
  LANGUAGE plpgsql AS $$
  DECLARE
    object_column text := TG_ARGV[0];
    object_id uuid := (to_jsonb(NEW) ->> object_column)::uuid;
    keyed boolean;
    value text;
  BEGIN
    keyed := EXISTS (
      SELECT 1 FROM shared_object_keys k
       WHERE (object_column = 'link_id' AND k.link_id = object_id)
          OR (object_column = 'budget_id' AND k.budget_id = object_id));
    FOR i IN 1 .. TG_NARGS - 1 LOOP
      value := to_jsonb(NEW) ->> TG_ARGV[i];
      CONTINUE WHEN value IS NULL;
      CONTINUE WHEN TG_OP = 'UPDATE' AND value IS NOT DISTINCT FROM (to_jsonb(OLD) ->> TG_ARGV[i]);
      IF left(value, 6) = 'sk:v1:' THEN
        IF NOT keyed OR left(value, 43) <> 'sk:v1:' || object_id::text || ':' THEN
          RAISE EXCEPTION 'a shared text is under its own object''s key'
            USING ERRCODE = 'check_violation';
        END IF;
      ELSIF keyed THEN
        RAISE EXCEPTION 'a shared object with a key takes no clear text'
          USING ERRCODE = 'check_violation';
      END IF;
    END LOOP;
    RETURN NEW;
  END
$$;--> statement-breakpoint
CREATE TRIGGER "shared_claims_shared_text" BEFORE INSERT OR UPDATE OF "title", "dispute_note" ON "shared_claims"
  FOR EACH ROW EXECUTE FUNCTION refuse_clear_shared_text('link_id', 'title', 'dispute_note');--> statement-breakpoint
CREATE TRIGGER "shared_budget_lines_shared_text" BEFORE INSERT OR UPDATE OF "name" ON "shared_budget_lines"
  FOR EACH ROW EXECUTE FUNCTION refuse_clear_shared_text('budget_id', 'name');--> statement-breakpoint
CREATE TRIGGER "shared_budget_spending_shared_text" BEFORE INSERT OR UPDATE OF "label" ON "shared_budget_spending"
  FOR EACH ROW EXECUTE FUNCTION refuse_clear_shared_text('budget_id', 'label');
--> statement-breakpoint
-- A line's name or a target could not be changed: the month check read
-- `member_user_id`, which only months have (PL/pgSQL resolves every field of
-- a condition). The same rules, the month ones for months only.
CREATE OR REPLACE FUNCTION shared_budget_rows_stay() RETURNS trigger
  LANGUAGE plpgsql AS $$
  BEGIN
    IF TG_OP = 'UPDATE' AND NEW.budget_id IS DISTINCT FROM OLD.budget_id THEN
      RAISE EXCEPTION 'a shared budget row stays in its budget'
        USING ERRCODE = 'check_violation';
    END IF;
    IF TG_TABLE_NAME = 'shared_budget_months' THEN
      IF pg_trigger_depth() = 1
         AND (CASE WHEN TG_OP = 'DELETE' THEN OLD.member_user_id ELSE NEW.member_user_id END)
             IS DISTINCT FROM app_user_id()
         AND EXISTS (SELECT 1 FROM shared_budgets b WHERE b.id =
             (CASE WHEN TG_OP = 'DELETE' THEN OLD.budget_id ELSE NEW.budget_id END)) THEN
        RAISE EXCEPTION 'each member writes their own month'
          USING ERRCODE = 'check_violation';
      END IF;
      IF TG_OP = 'UPDATE' AND NEW.member_user_id IS DISTINCT FROM OLD.member_user_id THEN
        RAISE EXCEPTION 'a month stays its member''s'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END
$$;