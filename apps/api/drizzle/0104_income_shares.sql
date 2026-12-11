DROP VIEW "public"."transaction_lines";--> statement-breakpoint
CREATE VIEW "public"."transaction_lines" AS (select t.id, s.id as split_id, t.account_id, t.import_id, t.booking_date, ((case when s.id is null then t.amount_cents else s.amount_cents end) + coalesce(ra.adjust_cents, 0) - (case when t.account_id is null then 0 else coalesce(ra.income_shares_cents, 0) end) + (case when (case when s.id is null then t.amount_cents else s.amount_cents end) < 0 then 1 else -1 end) * coalesce(pa.settled_cents, 0))::bigint as amount_cents, case when s.id is null then t.amount_cents else s.amount_cents end as gross_amount_cents, t.raw_label, t.merchant, coalesce(lc.kind, t.kind) as kind, coalesce(s.category_id, t.category_id) as category_id, t.needs_review, (t.is_one_off or t.prepaid_item_id is not null) as is_one_off, t.manual, t.prepaid_item_id, t.paid_by_contact_id from transactions t left join transaction_splits s on s.transaction_id = t.id left join categories lc on lc.id = coalesce(s.category_id, t.category_id) left join (select r.transaction_id, r.split_id, sum(case when r.direction = 'owed_to_me' then r.amount_cents - r.forgiven_cents else r.forgiven_cents end) as adjust_cents, sum(case when r.direction = 'i_owe' then r.amount_cents else 0 end) as income_shares_cents from receivables r group by r.transaction_id, r.split_id) ra on ra.transaction_id = t.id and coalesce(ra.split_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(s.id, '00000000-0000-0000-0000-000000000000'::uuid) left join (select transaction_id, split_id, sum(amount_cents) as settled_cents from receivable_payments where transaction_id is not null group by transaction_id, split_id) pa on pa.transaction_id = t.id and coalesce(pa.split_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(s.id, '00000000-0000-0000-0000-000000000000'::uuid));--> statement-breakpoint
ALTER VIEW "transaction_lines" SET (security_invoker = true);--> statement-breakpoint
-- #950: what is owed follows the sign of its line. A contact owes the owner
-- (`owed_to_me`) on money out of one of his accounts; the owner owes a
-- contact (`i_owe`) on an expense they paid for him (« Quelqu'un a payé pour
-- moi », money out without an account) or on an income of one of his
-- accounts he shares with them (« Partager ce revenu »: money in, kind
-- income). Checked on every receivable written and every transaction whose
-- amount, kind or account changes.
CREATE OR REPLACE FUNCTION receivable_fits_line(receivable_id uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$
  select case
    when r.direction = 'owed_to_me' then
      t.account_id is not null and coalesce(s.amount_cents, t.amount_cents) < 0
    else
      (t.paid_by_contact_id is not null and coalesce(s.amount_cents, t.amount_cents) < 0)
      or (t.account_id is not null and coalesce(s.amount_cents, t.amount_cents) > 0
          and coalesce(sc.kind, t.kind) = 'income')
  end
  from receivables r
  join transactions t on t.id = r.transaction_id
  left join transaction_splits s on s.id = r.split_id
  left join categories sc on sc.id = s.category_id
  where r.id = receivable_id
$$;--> statement-breakpoint
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM receivables r WHERE NOT receivable_fits_line(r.id);
  IF n > 0 THEN
    RAISE EXCEPTION 'receivables_direction_follows_line: % rows owed on a line of the wrong sign', n;
  END IF;
END $$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION receivables_direction_follows_line() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NOT receivable_fits_line(NEW.id) THEN
    RAISE EXCEPTION 'what is owed follows its line: owed to the owner on money out, owed by him on a bill paid for him or an income he shares'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "receivables_direction_follows_line"
  AFTER INSERT OR UPDATE OF direction, transaction_id, split_id ON "receivables"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION receivables_direction_follows_line();--> statement-breakpoint
CREATE OR REPLACE FUNCTION transactions_keep_receivables_fitting() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM receivables r
    WHERE r.transaction_id = NEW.id AND NOT receivable_fits_line(r.id)
  ) THEN
    RAISE EXCEPTION 'what is owed follows its line: owed to the owner on money out, owed by him on a bill paid for him or an income he shares'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "transactions_keep_receivables_fitting"
  AFTER UPDATE OF amount_cents, kind, account_id, paid_by_contact_id ON "transactions"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION transactions_keep_receivables_fitting();
