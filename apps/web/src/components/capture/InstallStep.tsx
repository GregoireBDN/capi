import { Button } from '@capi/ui'
import { captureCode, uniqueName } from '@capi/shared/accesses'
import {
  CAPTURE_WORDS,
  INSTALL_TITLES,
  installBack,
  linkShortcut,
  SHORTCUT_LINKS,
} from '@capi/shared/capture-setup'
import type { InstallPhase, ShortcutFile } from '@capi/shared/capture-setup'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DownloadIcon, LinkIcon } from 'lucide-react'
import { useState } from 'react'
import {
  accessTokenErrorMessage,
  accessTokenKeys,
  accessTokensQuery,
  createAccessToken,
} from '#/components/access-tokens'
import { ReauthForm } from '#/components/auth'
import { useAuth } from '#/lib/auth-context'
import { needsReauth } from '#/lib/reauth'
import { toast } from '#/lib/toast'
import { openApp } from './open-app'
import { ShortcutsMark } from './ShortcutsMark'

/**
 * The two keys that set a way up (#1821). « Relier » makes the code the shortcut
 * needs (#1017: it only notes payments), shown nowhere and kept in this
 * state only, then opens the shortcut with it and says it is ready.
 */
export function useInstall() {
  const queryClient = useQueryClient()
  const tokens = useQuery(accessTokensQuery)
  const [phase, setPhase] = useState<InstallPhase>('install')
  const [token, setToken] = useState<string | null>(null)
  const open = (file: ShortcutFile, code: string) => {
    openApp(linkShortcut(file, captureCode(window.location.origin, code)))
    setPhase('ready')
  }
  const create = useMutation({
    mutationFn: () =>
      createAccessToken({
        name: uniqueName(
          'Téléphone',
          (tokens.data ?? []).map(({ name }) => name),
        ),
        scope: 'capture',
        expiresInDays: null,
      }),
    onSuccess: (created) => {
      setToken(created.token)
      setPhase('link')
      // Not waited for: iOS opens an app only soon after the tap.
      void queryClient.invalidateQueries({ queryKey: accessTokenKeys.all })
    },
    onError: (error) => {
      if (needsReauth(error)) setPhase('identity')
      else toast.error(accessTokenErrorMessage(error))
    },
  })
  return {
    phase,
    busy: create.isPending,
    /** Done before: on to the next. */
    pass: () => setPhase(phase === 'install' ? 'link' : 'ready'),
    back: () => setPhase(installBack(phase)),
    link: (file: ShortcutFile) => {
      if (token) open(file, token)
      else create.mutate(undefined, { onSuccess: (c) => open(file, c.token) })
    },
    /** Who one is, known again: the code is made, « Relier » opens with it. */
    again: () => create.mutate(),
  }
}

export type Install = ReturnType<typeof useInstall>

/** Install, then link: one key at a time, in the way's own panel. */
export function InstallStep({
  install,
  phase,
  file,
}: {
  install: Install
  phase: Exclude<InstallPhase, 'ready'>
  file: ShortcutFile
}) {
  const { user } = useAuth()
  const title = (
    <h3 className="w-full text-center text-lg leading-tight font-semibold text-balance">
      {INSTALL_TITLES[phase]}
    </h3>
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
      aria-label={INSTALL_TITLES[phase]}
      className="card-surface flex flex-[1_0_auto] flex-col items-center justify-center gap-5 rounded-3xl px-4 py-5 text-center"
    >
      <ShortcutsMark className="size-[72px]" />
      {title}
      {phase === 'link' ? (
        <Button
          type="button"
          size="xl"
          loading={install.busy}
          onClick={() => install.link(file)}
        >
          <LinkIcon aria-hidden />
          {CAPTURE_WORDS.link}
        </Button>
      ) : (
        <Button asChild size="xl">
          <a href={SHORTCUT_LINKS[file]} onClick={install.pass}>
            <DownloadIcon aria-hidden />
            {CAPTURE_WORDS.install}
          </a>
        </Button>
      )}
    </section>
  )
}
