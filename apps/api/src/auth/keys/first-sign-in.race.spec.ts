import '#/load-env'
import { randomBytes, randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { webauthnCredentialsTable } from '#/auth/passkeys/passkeys.schema'
import { DatabaseService } from '#/database/database.service'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { userKeysTable } from './user-keys.schema'
import { UserKeysService } from './user-keys.service'

/**
 * An account's first sign-ins at the same moment (#1969): one makes the data
 * key, the others open that one, never a database error (500). Rows two
 * transactions see must be committed: users of this spec only, deleted at
 * the end, in the `races` project that runs alone. Synthetic data.
 */
describe.skipIf(!process.env.DATABASE_URL)('first sign-ins at once', () => {
  const database = new DatabaseService()
  const keys = new UserKeysService(database)
  const users: string[] = []
  const PASSWORD = 'synthetic password'

  afterAll(async () => {
    for (const id of users)
      await database.asOwner(id, () =>
        database.db.delete(usersTable).where(eq(usersTable.id, id)),
      )
    await database.onModuleDestroy()
  })

  /** An account that never signed in, with one passkey. */
  async function newcomer() {
    const id = randomUUID()
    await database.db.insert(usersTable).values({
      id,
      email: `${id}@capi.test`,
      name: 'Spec race',
      ...acceptedTerms(),
    })
    users.push(id)
    const [passkey] = await database.db
      .insert(webauthnCredentialsTable)
      .values({
        userId: id,
        credentialId: randomUUID(),
        publicKey: 'synthetic',
        deviceType: 'multiDevice',
        name: 'Spec',
      })
      .returning({ id: webauthnCredentialsTable.id })
    return { user: { id, role: 'user' }, passkeyId: passkey.id }
  }

  const keyRows = (userId: string) =>
    database.db
      .select({ id: userKeysTable.id })
      .from(userKeysTable)
      .where(eq(userKeysTable.userId, userId))

  it('gives two passwords the same key', async () => {
    const { user } = await newcomer()
    const open = () => keys.openWithPassword(user, PASSWORD)
    const [one, two] = await Promise.all([open(), open()])
    expect(one).toBeInstanceOf(Buffer)
    expect(two).toEqual(one)
    expect(await open()).toEqual(one)
    expect(await keyRows(user.id)).toHaveLength(1)
  })

  it('gives the same passkey twice the same key', async () => {
    const { user, passkeyId } = await newcomer()
    const prf = randomBytes(32)
    const open = () => keys.openWithPasskey(user, passkeyId, prf)
    const [one, two] = await Promise.all([open(), open()])
    expect(one).toBeInstanceOf(Buffer)
    expect(two).toEqual(one)
    expect(await open()).toEqual(one)
    expect(await keyRows(user.id)).toHaveLength(1)
  })

  it('lets a password and a passkey in, one of them holding the key', async () => {
    const { user, passkeyId } = await newcomer()
    const opened = await Promise.all([
      keys.openWithPassword(user, PASSWORD),
      keys.openWithPasskey(user, passkeyId, randomBytes(32)),
    ])
    // The other session stays locked, as when the key was made before it.
    expect(opened.filter((key) => key !== null)).toHaveLength(1)
    expect(await keyRows(user.id)).toHaveLength(1)
  })
})
