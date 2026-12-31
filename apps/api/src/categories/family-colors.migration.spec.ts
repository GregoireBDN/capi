import '#/load-env'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORIES } from '#/database/default-categories/default-categories'

const MIGRATION = resolve(__dirname, '../../drizzle/0141_family_colors.sql')
const ROLLBACK = Symbol('rollback')

/**
 * Migration 0141 (#1722), run again on synthetic rows inside a transaction
 * that is rolled back.
 */
describe.skipIf(!process.env.DATABASE_URL)(
  'migration 0141: one hue for each family (database)',
  () => {
    let client: postgres.Sql
    beforeAll(() => {
      client = postgres(process.env.DATABASE_URL!, { max: 1 })
    })
    afterAll(() => client.end())

    it('moves the colours it made, never one the user chose', async () => {
      await client
        .begin(async (sql) => {
          const owner = async (email: string) => {
            const [{ id }] = await sql`
              INSERT INTO users (email, name, terms_accepted_at, terms_version)
              VALUES (${email}, 'Spec', now(), current_date) RETURNING id`
            await sql`select set_config('app.user_id', ${id as string}, true)`
            return id as string
          }
          const category = (slug: string, color: string | null) => sql`
            INSERT INTO categories (slug, name, kind, color)
            VALUES (${slug}, ${slug}, 'expense', ${color})`
          const colors = async (id: string) => {
            await sql`select set_config('app.user_id', ${id}, true)`
            const rows = await sql`
              SELECT slug, color FROM categories WHERE user_id = ${id}`
            return Object.fromEntries(rows.map((r) => [r.slug, r.color]))
          }

          const first = await owner('family-colors-1@capi.test')
          await category('groceries', '#d97706')
          await category('rent', '#123456')
          await category('my_own', '#d97706')
          await category('no_color', null)
          const second = await owner('family-colors-2@capi.test')
          await category('taxes', '#9F1239')

          await sql.unsafe(readFileSync(MIGRATION, 'utf8'))

          const family = (slug: string) =>
            DEFAULT_CATEGORIES.find((one) => one.slug === slug)!.color
          expect(await colors(first)).toEqual({
            groceries: family('groceries'),
            rent: '#123456',
            my_own: '#d97706',
            no_color: null,
          })
          expect(await colors(second)).toEqual({ taxes: family('taxes') })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    })

    it('gives each default category the colour a new account gets', () => {
      const moved = [
        ...readFileSync(MIGRATION, 'utf8').matchAll(
          /\('(\w+)', '#\w{6}', '(#\w{6})'\)/g,
        ),
      ].map(([, slug, color]) => ({ slug, color }))
      expect(moved.length).toBeGreaterThan(20)
      for (const { slug, color } of moved) {
        // No longer default categories (#1772, #1834); their rows keep
        // their colour.
        if (['subscriptions', 'refunds'].includes(slug)) continue
        expect(DEFAULT_CATEGORIES.find((one) => one.slug === slug)?.color).toBe(
          color,
        )
      }
    })
  },
)
