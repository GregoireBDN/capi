import '#/load-env'
import postgres from 'postgres'
import { env } from '#/config/env'
import { encryptionKeyUse, encryptionSweep } from './encryption-sweep'

/**
 * `pnpm db:encrypt` (#569): encrypts what is still in clear, or under an old
 * key, in the encrypted columns, then prints how many values each key holds
 * (counts only). `migrate.ts` does the same on every deploy; this is for a
 * checkout (`pnpm db:migrate` runs it) and for a rotation's check
 * (docs/runbooks/secrets-rotation.md).
 */
async function main() {
  const client = postgres(env.MIGRATION_DATABASE_URL ?? env.DATABASE_URL, {
    max: 1,
    onnotice: () => {},
  })
  try {
    const changed = await encryptionSweep(client)
    console.log(`${changed} value(s) encrypted (#569).`)
    for (const [column, counts] of Object.entries(
      await encryptionKeyUse(client),
    )) {
      const parts = Object.entries(counts).map(([id, n]) => `${id}: ${n}`)
      if (parts.length > 0) console.log(`  ${column}  ${parts.join(', ')}`)
    }
  } finally {
    await client.end()
  }
}

main().catch((err: unknown) => {
  console.error('Encryption failed:', (err as Error).message)
  process.exit(1)
})
