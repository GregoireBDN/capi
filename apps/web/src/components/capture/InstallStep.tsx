import { Button, ChoiceTiles } from '@capi/ui'
import { captureCode, KEY_DURATIONS, uniqueName } from '@capi/shared/accesses'
import {
  CAPTURE_WORDS,
  INSTALL_TITLES,
  installBack,
  SHORTCUT_FILES,
} from '@capi/shared/capture-setup'
import type { InstallPhase, ShortcutFile } from '@capi/shared/capture-setup'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DownloadIcon } from 'lucide-react'
import { useState } from 'react'
import {
  accessTokenErrorMessage,
  accessTokenKeys,
  accessTokensQuery,
  createAccessToken,
} from '#/components/access-tokens'
import { ReauthForm } from '#/components/auth'
import { useAuth } from '#/lib/auth-context'
import { writeClipboard } from '#/lib/clipboard'
import { needsReauth } from '#/lib/reauth'
import { toast } from '#/lib/toast'
import { ShortcutsMark } from './PhoneScreen'

/**
 * The code the shortcut asks (#1017: it only notes payments), made in the
 * first step. Shown nowhere, kept in this state only: gone once the steps
 * close.
 */
export function useInstall() {
  const queryClient = useQueryClient()
  const tokens = useQuery(accessTokensQuery)
  const [phase, setPhase] = useState<InstallPhase>('start')
  const [days, setDays] = useState<number | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const create = useMutation({
    mutationFn: (expiresInDays: number | null) =>
      createAccessToken({
        name: uniqueName(
          'Téléphone',
          (tokens.data ?? []).map(({ name }) => name),
        ),
        scope: 'capture',
        expiresInDays,
      }),
    onSuccess: async (created) => {
      setToken(created.token)
      setPhase('ready')
      await queryClient.invalidateQueries({ queryKey: accessTokenKeys.all })
    },
    onError: (error) => {
      if (needsReauth(error)) setPhase('identity')
      else toast.error(accessTokenErrorMessage(error))
    },
  })
  return {
    phase,
    token,
    busy: create.isPending,
    begin: () => setPhase(token ? 'ready' : 'duration'),
    back: () => setPhase(installBack(phase)),
    choose: (chosen: number | null) => {
      setDays(chosen)
      create.mutate(chosen)
    },
    again: () => create.mutate(days),
  }
}

export type Install = ReturnType<typeof useInstall>

/** The first step once begun, in place of its card. */
export function InstallStep({
  install,
  file,
}: {
  install: Install
  file: ShortcutFile
}) {
  const { user } = useAuth()
  const { phase, token, busy } = install
  if (phase === 'start') return null
  const title = (
    <h3 className="w-full text-center text-lg leading-tight font-semibold text-balance">
      {INSTALL_TITLES[phase]}
    </h3>
  )
  if (phase === 'duration')
    return (
      <section
        aria-label={INSTALL_TITLES.duration}
        aria-busy={busy}
        className="flex flex-[1_0_auto] flex-col gap-4 pt-2"
      >
        {title}
        <ChoiceTiles
          aria-label="Durée"
          layout="cards"
          advance
          disabled={busy}
          options={KEY_DURATIONS.map(({ label }) => ({ value: label, label }))}
          value={null}
          onValueChange={(label) =>
            install.choose(
              KEY_DURATIONS.find((one) => one.label === label)?.days ?? null,
            )
          }
        />
      </section>
    )
  // From the top, never centred: the panel's height changes when the field
  // loses the focus, and a key that slides under the finger loses its tap.
  if (phase === 'identity')
    return (
      <section
        aria-label={INSTALL_TITLES.identity}
        className="flex flex-[1_0_auto] flex-col gap-4 pt-2"
      >
        {title}
        <div className="card-surface space-y-4 rounded-3xl p-5">
          <ReauthForm email={user?.email ?? ''} onConfirmed={install.again} />
        </div>
      </section>
    )
  return (
    <section
      aria-label={INSTALL_TITLES.ready}
      className="card-surface flex flex-[1_0_auto] flex-col items-center justify-center gap-5 rounded-3xl px-4 py-5 text-center"
    >
      <ShortcutsMark className="size-[72px]" />
      {title}
      <InstallKey token={token ?? ''} file={file} />
    </section>
  )
}

/** One tap: the code is copied, then Raccourcis opens on the shortcut. */
function InstallKey({ token, file }: { token: string; file: ShortcutFile }) {
  const href = SHORTCUT_FILES[file]
  return (
    <Button
      asChild
      size="xl"
      className="max-w-full max-[360px]:px-3 max-[360px]:text-base"
    >
      <a
        href={href}
        onClick={(event) => {
          event.preventDefault()
          void writeClipboard(captureCode(window.location.origin, token)).then(
            () => window.location.assign(href),
            () => toast.error('Code pas copié, réessaie'),
          )
        }}
      >
        <DownloadIcon aria-hidden className="max-[360px]:hidden" />
        {CAPTURE_WORDS.install}
      </a>
    </Button>
  )
}
