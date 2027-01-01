import { useEffect, useRef } from 'react'
import { AddCrypto } from '#/crypto/add/AddCrypto'
import type { AddTrail } from '#/crypto/add/AddCrypto'
import { accountsQuery, modulesQuery, queryClient } from '#/lib/queries'
import { switchModuleTo } from '#/settings/queries'

/** Asked again when the phone had no answer. */
const TRIES = 3

/** Its module on, when it was not; answers whether it was. */
async function openModule(left = TRIES): Promise<boolean> {
  try {
    const { modules } = await queryClient.fetchQuery(modulesQuery)
    if (modules.some(({ id, enabled }) => id === 'crypto' && enabled))
      return true
    await switchModuleTo('crypto', true)
    // What was asked before it was on is asked again.
    await queryClient.invalidateQueries({ queryKey: ['crypto'] })
    return false
  } catch {
    return left > 1 ? openModule(left - 1) : true
  }
}

/**
 * « Crypto » of « Tu as » (#1954): the journey of the Crypto page. Its
 * module is switched on as it opens, since the search, the prices and the
 * files answer 404 without it, and off again when nothing was added.
 */
export function CryptoStep({
  onDone,
  onBack,
  onTrail,
}: {
  onDone: () => void
  onBack: () => void
  /** Its own screens, for the swipe from the edge. */
  onTrail: (trail: AddTrail | null) => void
}) {
  const wasOn = useRef<Promise<boolean> | null>(null)
  useEffect(() => {
    wasOn.current ??= openModule()
  }, [])

  async function leave() {
    const accounts = await queryClient.fetchQuery(accountsQuery)
    const held = accounts.some(({ type }) => type === 'crypto')
    // « Tu as » is read afresh as soon as there is something to count.
    if (held) return onDone()
    onBack()
    if ((await wasOn.current) === false)
      await switchModuleTo('crypto', false).catch(() => undefined)
  }
  return (
    <AddCrypto
      doneLabel="Continuer"
      onBack={() => void leave()}
      onDone={() => void leave()}
      onTrail={onTrail}
    />
  )
}
