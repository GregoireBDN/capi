import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { AddCrypto, cryptoKeys } from '#/components/crypto'
import type { AddTrail } from '#/components/crypto'
import { forgetModules } from '#/lib/module-guard'
import { useModuleOn } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import { switchOn } from './first-account'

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
  /** Its own screens, for the browser's back. */
  onTrail: (trail: AddTrail | null) => void
}) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const isOn = useModuleOn('crypto')
  const [wasOn] = useState(isOn)
  const { mutate: open } = useMutation({
    mutationFn: () => switchOn('crypto'),
    retry: 2,
    // What was asked before it was on is asked again.
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: cryptoKeys.all }),
  })
  useEffect(() => {
    if (!wasOn) open()
  }, [wasOn, open])

  async function leave() {
    const accounts = await queryClient.fetchQuery(accountsQuery)
    const held = accounts.some(({ type }) => type === 'crypto')
    if (!wasOn) {
      if (!held) await switchOn('crypto', false).catch(() => undefined)
      // The app reads its modules again.
      forgetModules()
      await router.invalidate()
    }
    // « Tu as » is read afresh as soon as there is something to count.
    if (held) onDone()
    else onBack()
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
