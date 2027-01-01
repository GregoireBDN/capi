import '#/load-env'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { encryptField } from '#/common/encryption/field-encryption'

/**
 * Migration 0125 (#1230): every offset undone, both sides open again, each
 * person's net unchanged. The test database is already migrated, so the old
 * shape (`receivable_offsets`, `offset_id`, `always_offset` and the balance
 * triggers) is put back first in a transaction that is rolled back, then the
 * whole migration runs on synthetic rows.
 */

const MIGRATION = resolve(__dirname, '../../drizzle/0125_no_offsets.sql')
const ROLLBACK = Symbol('rollback')

function statements(): string[] {
  return readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter(Boolean)
}

/** The shape before 0125, enough for its statements to run. */
const OLD_SHAPE = `
  CREATE TABLE receivable_offsets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL DEFAULT app_user_id() REFERENCES users (id) ON DELETE CASCADE,
    contact_id uuid NOT NULL REFERENCES contacts (id),
    amount_cents bigint NOT NULL,
    offset_on date NOT NULL,
    automatic boolean NOT NULL DEFAULT false
  );
  ALTER TABLE receivable_offsets ENABLE ROW LEVEL SECURITY;
  ALTER TABLE receivable_offsets FORCE ROW LEVEL SECURITY;
  CREATE POLICY receivable_offsets_owner ON receivable_offsets
    USING (user_id = (SELECT app_user_id()))
    WITH CHECK (user_id = (SELECT app_user_id()));
  ALTER TABLE receivable_payments
    ADD COLUMN offset_id uuid REFERENCES receivable_offsets (id) ON DELETE CASCADE;
  ALTER TABLE receivable_payments
    ADD CONSTRAINT receivable_payments_offset_without_transaction
    CHECK (offset_id IS NULL OR transaction_id IS NULL);
  ALTER TABLE contacts ADD COLUMN always_offset boolean NOT NULL DEFAULT false;
  CREATE FUNCTION receivable_offset_check(checked uuid) RETURNS void
    LANGUAGE sql AS 'SELECT';
  CREATE FUNCTION receivable_offsets_balanced() RETURNS trigger
    LANGUAGE plpgsql AS 'BEGIN RETURN NULL; END';
  CREATE CONSTRAINT TRIGGER receivable_offsets_balanced
    AFTER INSERT OR UPDATE ON receivable_offsets DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION receivable_offsets_balanced();
  CREATE CONSTRAINT TRIGGER receivable_payments_offset_balanced_insert
    AFTER INSERT ON receivable_payments DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW WHEN (NEW.offset_id IS NOT NULL)
    EXECUTE FUNCTION receivable_offsets_balanced();
  CREATE CONSTRAINT TRIGGER receivable_payments_offset_balanced_update
    AFTER UPDATE ON receivable_payments DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW WHEN (OLD.offset_id IS NOT NULL OR NEW.offset_id IS NOT NULL)
    EXECUTE FUNCTION receivable_offsets_balanced();
  CREATE CONSTRAINT TRIGGER receivable_payments_offset_balanced_delete
    AFTER DELETE ON receivable_payments DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW WHEN (OLD.offset_id IS NOT NULL)
    EXECUTE FUNCTION receivable_offsets_balanced();
`

describe.skipIf(!process.env.DATABASE_URL)(
  'migration 0125: no more offsets (database)',
  () => {
    let client: postgres.Sql

    beforeAll(() => {
      client = postgres(process.env.DATABASE_URL!, {
        max: 1,
        onnotice: () => undefined,
      })
    })

    afterAll(async () => {
      await client.end()
    })

    it('undoes every offset: the items open again, each net unchanged, other repayments kept', async () => {
      await client
        .begin(async (sql) => {
          // The owner first, then the table locks (as in 0044's spec).
          const [owner] = await sql`
            INSERT INTO users (email, name, terms_accepted_at, terms_version)
            VALUES ('spec-offsets@capi.test', 'Spec owner', now(), current_date)
            RETURNING id
          `
          await sql.unsafe(OLD_SHAPE)
          await sql`select set_config('app.user_id', ${owner.id}, true)`
          const [checking] = await sql`
            INSERT INTO accounts (name, type) VALUES ('Compte fictif', 'checking')
            RETURNING id`
          const [camille] = await sql`
            INSERT INTO contacts (name, match_labels, always_offset)
            VALUES ('Contact fictif', ${encryptField('match_labels', '[]')}, true)
            RETURNING id`
          // She owes 40 € on a dinner; the owner owes her 25 € on a cinema.
          const [dinner] = await sql`
            INSERT INTO transactions (account_id, booking_date, amount_cents, raw_label, kind, manual, dedupe_hash)
            VALUES (${checking.id}, '2026-10-08', -8000, 'CB BRASSERIE FICTIVE', 'expense', true, 'manual:00000000-0000-4000-8000-0000000012a1')
            RETURNING id`
          const [cinema] = await sql`
            INSERT INTO transactions (paid_by_contact_id, booking_date, amount_cents, raw_label, kind, manual, dedupe_hash)
            VALUES (${camille.id}, '2026-10-12', -2500, 'Cinéma fictif', 'expense', true, 'manual:00000000-0000-4000-8000-0000000012a0')
            RETURNING id`
          const [owed] = await sql`
            INSERT INTO receivables (direction, transaction_id, contact_id, amount_cents)
            VALUES ('owed_to_me', ${dinner.id}, ${camille.id}, 4000) RETURNING id`
          const [owe] = await sql`
            INSERT INTO receivables (direction, transaction_id, contact_id, amount_cents)
            VALUES ('i_owe', ${cinema.id}, ${camille.id}, 2500) RETURNING id`
          // 5 € « Réglé autrement », then 25 € offset on each side.
          await sql`
            INSERT INTO receivable_payments (receivable_id, amount_cents, paid_on)
            VALUES (${owed.id}, 500, '2026-10-15')`
          const [offset] = await sql`
            INSERT INTO receivable_offsets (contact_id, amount_cents, offset_on)
            VALUES (${camille.id}, 2500, '2026-10-20') RETURNING id`
          await sql`
            INSERT INTO receivable_payments (receivable_id, amount_cents, paid_on, offset_id)
            VALUES (${owed.id}, 2500, '2026-10-20', ${offset.id}),
                   (${owe.id}, 2500, '2026-10-20', ${offset.id})`

          const left = () => sql<{ direction: string; left: string }[]>`
            SELECT r.direction, r.amount_cents - r.forgiven_cents
              - coalesce((SELECT sum(p.amount_cents) FROM receivable_payments p
                          WHERE p.receivable_id = r.id), 0) AS left
            FROM receivables r WHERE r.contact_id = ${camille.id}
            ORDER BY r.direction`
          const net = (rows: { direction: string; left: string }[]) =>
            rows.reduce(
              (sum, row) =>
                sum +
                (row.direction === 'owed_to_me' ? 1 : -1) * Number(row.left),
              0,
            )
          const before = await left()
          expect(before.map((row) => Number(row.left))).toEqual([1000, 0])

          // The rows above as committed: no check of theirs left pending.
          await sql`set constraints all immediate`
          await sql`set constraints all deferred`
          for (const statement of statements()) await sql.unsafe(statement)

          const after = await left()
          expect(after.map((row) => [row.direction, Number(row.left)])).toEqual(
            [
              ['owed_to_me', 3500],
              ['i_owe', 2500],
            ],
          )
          expect(net(after)).toBe(net(before))
          const payments = await sql`
            SELECT amount_cents FROM receivable_payments
            WHERE receivable_id IN (${owed.id}, ${owe.id})`
          expect(payments.map((p) => Number(p.amount_cents))).toEqual([500])
          const gone = await sql`
            SELECT
              to_regclass('receivable_offsets') AS offsets,
              (SELECT count(*) FROM information_schema.columns
                WHERE (table_name, column_name) IN
                  (('receivable_payments', 'offset_id'), ('contacts', 'always_offset')))::int AS columns`
          expect(gone[0]).toEqual({ offsets: null, columns: 0 })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    })
  },
)
