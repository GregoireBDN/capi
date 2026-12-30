import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { ScanFaceIcon } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { toast } from '#/lib/toast'
import type { VaultStatusDto } from '#/api/types.gen'
import { ReauthSheet } from '#/components/auth'
import { dataKeyKeys } from '#/components/data-key'
import { needsReauth } from '#/lib/reauth'
import { STILL_LOCKED, vaultContents } from '@capi/shared/documents'
import { VAULT_HANDOFF_MS, VAULT_OK_MS } from '@capi/shared/vault-folder'
import type { VaultPhase } from '@capi/shared/vault-folder'
import { VaultFolder } from './VaultFolder'
import { markVaultYes, reducedMotion } from './vault-flight'
import { accountsQuery } from '#/lib/queries'
import {
  vaultQuery,
  documentErrorMessage,
  documentsQuery,
  unlockVault,
  vaultLockedReason,
} from './queries'

/**
 * The vault closed: a folder and its « Ouvrir » key (the owner's
 * « Dossier », 2026-12-28). A sign-in too old asks Face ID or the
 * password; a session that does not hold the data key (#789: signed in with
 * a passkey that cannot open it) asks the password here, never a detour
 * through Réglages › Sécurité. The folder opens only once that passed.
 */
export function VaultClosed({
  status,
  email,
}: {
  status: VaultStatusDto
  email: string
}) {
  const queryClient = useQueryClient()
  const [ask, setAsk] = useState<'reauth' | 'password' | null>(null)
  // The folder opens once the vault said yes, never before (the owner,
  // 2026-12-18): until then only the key waits.
  const [phase, setPhase] = useState<VaultPhase>('closed')
  const folder = useRef<HTMLButtonElement>(null)
  const unlock = useMutation({
    mutationFn: unlockVault,
    onSuccess: async (opened) => {
      setAsk(null)
      const key = queryClient.invalidateQueries({ queryKey: dataKeyKeys.all })
      if (!reducedMotion()) {
        setPhase('ok')
        // Everything the open vault needs loads while the folder opens: no
        // wait on the open folder, no spinner after it.
        await Promise.all([
          // The blocks leave just before the sheets settle: one gesture.
          wait(VAULT_OK_MS - VAULT_HANDOFF_MS),
          queryClient.prefetchQuery(documentsQuery),
          queryClient.prefetchQuery(accountsQuery),
        ])
        markVaultYes(folder.current?.getBoundingClientRect().top ?? null)
      }
      // The answer is the vault's new state: shown at once, no second read.
      queryClient.setQueryData(vaultQuery.queryKey, opened)
      await key
    },
    onError: (error) => {
      const reason = vaultLockedReason(error)
      if (reason === 'key' || reason === 'no-key') {
        // Still locked right after the password: say so, never loop.
        if (ask === 'password') {
          setAsk(null)
          toast.error(STILL_LOCKED[reason].title, {
            description: STILL_LOCKED[reason].description,
          })
        } else setAsk('password')
      } else if (needsReauth(error)) setAsk('reauth')
      else toast.error(documentErrorMessage(error))
    },
  })

  const open = () => {
    if (phase !== 'closed' || unlock.isPending) return
    if (!status.keyUnlocked) return setAsk('password')
    unlock.mutate()
  }
  const section = useFillToPageEnd()

  return (
    <>
      {/* On the page, no card (the owner, 2026-12-18). The folder sits in
          the middle of the room left and, on a phone, its key just above
          the tab bar, under the thumb (the owner, 2026-12-28). */}
      <section
        ref={section}
        aria-label="Coffre"
        data-phase={phase}
        className="flex min-h-[55dvh] flex-col items-center gap-8 overflow-x-clip md:justify-center"
      >
        <h2 className="sr-only">Coffre fermé</h2>
        {/* The folder opens the vault too; its key says so (the owner,
            2026-12-28: « un bouton… où tu appuies et ensuite ça lance
            l'animation »). */}
        <div className="flex flex-1 items-center md:flex-none">
          <button
            ref={folder}
            type="button"
            tabIndex={-1}
            aria-hidden
            className="cursor-pointer rounded-[22px] outline-none transition-[scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]"
            onClick={open}
          >
            <VaultFolder phase={phase} />
          </button>
        </div>
        <Button
          size="lg"
          // Its work done, the key leaves the folder the floor.
          className={cn(
            'w-full transition-opacity duration-150 md:max-w-[230px]',
            phase === 'ok' && 'pointer-events-none opacity-0!',
          )}
          iconStart={<ScanFaceIcon />}
          loading={unlock.isPending && phase === 'closed'}
          aria-label={
            status.count > 0
              ? `Ouvrir le coffre, ${vaultContents(status.count, status.usedBytes)}`
              : 'Ouvrir le coffre'
          }
          onClick={open}
        >
          Ouvrir
        </Button>
      </section>
      <ReauthSheet
        open={ask !== null}
        onOpenChange={(next) => {
          if (!next) setAsk(null)
        }}
        email={email}
        purpose="ouvrir le coffre"
        title="Ouvrir le coffre"
        description={
          ask === 'password'
            ? 'Votre mot de passe, une fois sur cet appareil.'
            : 'Cet appareil ou mot de passe.'
        }
        passwordOnly={ask === 'password'}
        onContinue={() => unlock.mutate()}
      />
    </>
  )
}

/**
 * A section that reaches the end of the page's room: its height is what
 * is left of the app's scroller under it, less the page's own end.
 */
function useFillToPageEnd() {
  const section = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = section.current
    const page = el?.closest<HTMLElement>('#main-content')
    const scroller = page?.parentElement
    if (!el || !page || !scroller) return
    const fit = () => {
      const end = parseFloat(getComputedStyle(page).paddingBottom)
      const above =
        el.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop
      el.style.minHeight = `${scroller.clientHeight - above - end}px`
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(scroller)
    return () => watch.disconnect()
  }, [])
  return section
}

function wait(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, Math.max(0, ms)))
}
