import '#/load-env'
import { type SQL, sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { userKeysTable } from '#/auth/keys/user-keys.schema'
import { asTableOwner } from '#/database/testing/spec-owner'
import { assistantSpec } from '#/assistant/testing/with-assistant'

type Tx = Parameters<Parameters<ReturnType<typeof assistantSpec>>[0]>[0]['tx']

const UT = 'ut:v1:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
const HEX = 'a'.repeat(64)

/** What migration 0143 refuses (#1712), whoever writes. */
describe.skipIf(!process.env.DATABASE_URL)('assistant_words', () => {
  const withData = assistantSpec()

  /** The statement fails, naming `rule`; the transaction goes on. */
  async function refused(tx: Tx, rule: string, statement: SQL) {
    await expect(
      tx.transaction((sp) => sp.execute(statement)),
    ).rejects.toSatisfy((error: unknown) =>
      String((error as { cause?: unknown }).cause ?? error).includes(rule),
    )
  }

  const word = (said: string | null, shop: string | null = 'Superette') =>
    sql`insert into assistant_words (word, shop) values (${said}, ${shop})`

  it('names one thing, and only one', async () => {
    await withData(async ({ tx, accountId }) => {
      const rule = 'assistant_words_names_one_thing'
      await refused(tx, rule, word('la salle', null))
      await refused(
        tx,
        rule,
        sql`insert into assistant_words (word, shop, account_id)
            values ('la salle', 'Superette', ${accountId})`,
      )
    })
  })

  it('has one meaning a word, clear or by its keyed hash', async () => {
    await withData(async ({ tx }) => {
      const rule = 'assistant_words_word_unique'
      await tx.execute(word('la salle'))
      await refused(tx, rule, word('La Salle'))
      const hidden = sql`insert into assistant_words (word, word_index, shop)
        values (${UT}, ${HEX}, ${UT})`
      await tx.execute(hidden)
      await refused(tx, rule, hidden)
    })
  })

  it('is a word or a few, never blank', async () => {
    await withData(async ({ tx }) => {
      await refused(tx, 'assistant_words_word_length', word('x'.repeat(61)))
      await refused(tx, 'assistant_words_word_length', word(' '))
      await refused(
        tx,
        'assistant_words_shop_length',
        word('la salle', 'x'.repeat(256)),
      )
      await refused(tx, 'assistant_words_shop_length', word('la salle', ' '))
    })
  })

  it('carries its keyed hash once encrypted, and only then', async () => {
    await withData(async ({ tx }) => {
      const indexed = (said: string, index: string | null) =>
        sql`insert into assistant_words (word, word_index, shop)
            values (${said}, ${index}, 'Superette')`
      const together = 'assistant_words_word_index_with_encrypted_word'
      await refused(tx, together, indexed('la salle', HEX))
      await refused(tx, together, indexed(UT, null))
      await refused(
        tx,
        'assistant_words_word_index_hex',
        indexed(UT, 'Z'.repeat(64)),
      )
    })
  })

  it('is never in clear once the user has moved to their key', async () => {
    await withData(async ({ tx }) => {
      await tx.insert(userKeysTable).values({
        userId: sql`app_user_id()`,
        publicKey: 'x',
        wrappedPrivateKey: 'uk:v1:a:b',
        textEncryptedAt: new Date(),
      })
      await refused(
        tx,
        'assistant_words.word must be under the user',
        word('la salle', UT),
      )
      await refused(
        tx,
        'assistant_words.shop must be under the user',
        sql`insert into assistant_words (word, word_index, shop)
            values (${UT}, ${HEX}, 'Superette')`,
      )
    })
  })

  it('names something of its own owner, and goes with it', async () => {
    await withData(async ({ tx, accountId }) => {
      const [{ other }] = await tx.execute<{ other: string }>(sql`
        insert into users (email, name, terms_version, terms_accepted_at)
        select 'autre-mot@capi.test', 'Autre', terms_version, now()
        from users limit 1 returning id as other`)
      const theirs = sql`insert into assistant_words (user_id, word, account_id)
        values (${other}, 'la baraque', ${accountId})`
      await refused(tx, 'row-level security', theirs)
      // Nor by whoever the policies do not apply to.
      await asTableOwner(tx, () =>
        refused(tx, 'assistant_words_account_id_owner_fk', theirs),
      )
      await tx.execute(sql`with aside as (
          insert into envelopes (name) values ('Vélo') returning id)
        insert into assistant_words (word, envelope_id)
        select 'le bas de laine', id from aside`)
      await tx.execute(sql`delete from envelopes`)
      expect(await tx.execute(sql`select 1 from assistant_words`)).toEqual([])
    })
  })
})
