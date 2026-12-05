import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ensureAudit, preloadsPgaudit } from './audit'

describe('preloadsPgaudit (#754)', () => {
  it('finds pgaudit in a shared_preload_libraries list', () => {
    expect(preloadsPgaudit('pgaudit')).toBe(true)
    expect(preloadsPgaudit('pg_stat_statements, pgaudit')).toBe(true)
    expect(preloadsPgaudit('"pgaudit",auto_explain')).toBe(true)
  })

  it('is false when it is missing or only part of a name', () => {
    expect(preloadsPgaudit('')).toBe(false)
    expect(preloadsPgaudit('pg_stat_statements')).toBe(false)
    expect(preloadsPgaudit('pgaudit_extra')).toBe(false)
  })
})

describe.skipIf(!process.env.DATABASE_URL)('ensureAudit (#754)', () => {
  let client: postgres.Sql

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} })
  })

  afterAll(async () => {
    await client.end()
  })

  // Dev, CI and specs run the official image, without pgaudit: the deploy
  // step must leave them as they are.
  it('changes nothing where the server does not load pgaudit', async () => {
    const [{ preload }] = await client<{ preload: string }[]>`
      SELECT current_setting('shared_preload_libraries') AS preload
    `
    if (preloadsPgaudit(preload)) return
    const settings = () => client`
      SELECT setdatabase, setrole, setconfig FROM pg_db_role_setting ORDER BY 1, 2
    `
    const before = await settings()
    await expect(ensureAudit(client)).resolves.toBe(false)
    expect(await settings()).toEqual(before)
  })
})
