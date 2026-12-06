import { ConfirmDialog } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LaptopIcon, SmartphoneIcon, TabletIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { SessionDto } from '#/api/types.gen'
import { ReauthSheet } from '#/components/auth/ReauthSheet'
import { ApiRequestError } from '#/lib/queries'
import { needsReauth } from '#/lib/reauth'
import {
  revokeSession,
  sessionErrorMessage,
  sessionKeys,
  sessionsQuery,
} from './queries'

export const deviceName = (session: SessionDto) =>
  session.device ?? 'Appareil inconnu'

/** A phone, a tablet or a computer, from the coarse device name. */
function DeviceIcon({ device }: { device: string | null }) {
  if (device && /iPhone|Android/.test(device)) return <SmartphoneIcon />
  if (device?.includes('iPad')) return <TabletIcon />
  return <LaptopIcon />
}

/**
 * One device on one line: its icon, its name, « ici » for this one, a ✕ to
 * sign the others out; a red « ! » when it was cut by reuse detection.
 */
function SessionRow({
  session,
  onEnd,
}: {
  session: SessionDto
  onEnd: () => void
}) {
  const name = deviceName(session)
  return (
    <li className="flex min-h-12 items-center gap-2.5 px-1">
      <span
        aria-hidden
        className="bg-success/12 text-success grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-5"
      >
        <DeviceIcon device={session.device} />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium">
        {name}
      </span>
      {session.current ? (
        <span className="bg-primary/12 text-primary cap-trim rounded-full px-2.5 py-1.5 text-xs font-medium">
          Ici
        </span>
      ) : session.reuseDetectedAt ? (
        <span
          role="img"
          aria-label={`Déconnecté : réutilisation détectée le ${dateTimeFormat.format(new Date(session.reuseDetectedAt))}`}
          className="bg-destructive grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold text-white"
        >
          !
        </span>
      ) : (
        <button
          type="button"
          aria-label={`Déconnecter ${name}`}
          onClick={onEnd}
          className="touch-hitbox bg-muted text-muted-foreground hover:bg-destructive/12 hover:text-destructive focus-visible:ring-ring/50 relative grid size-7 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px] [&_svg]:size-4"
        >
          <XIcon aria-hidden />
        </button>
      )}
    </li>
  )
}

const dateTimeFormat = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
})

/**
 * Sécurité › « Appareils » sheet (#217, ASVS 3.3.4): the browsers and devices signed in to
 * the account (refresh-token families). Ending one revokes it: that device is
 * signed out at its next refresh, within 15 minutes. Needs a fresh session;
 * when the last sign-in is too old, `ReauthSheet` asks for the password or a
 * passkey first. This device signs out from the menu instead. A session ended
 * by reuse detection in the last 30 days stays listed with « Déconnecté :
 * réutilisation détectée » (#292), without an action.
 */
export function SessionsCard({ email }: { email: string }) {
  const queryClient = useQueryClient()
  const sessions = useQuery(sessionsQuery)
  const [toEnd, setToEnd] = useState<SessionDto | null>(null)
  // Kept after closing so the sheet's text doesn't change while it animates out.
  const [reauth, setReauth] = useState<SessionDto | null>(null)
  const [reauthOpen, setReauthOpen] = useState(false)

  const end = useMutation({
    mutationFn: (session: SessionDto) => revokeSession(session.id),
    onSuccess: async (_data, session) => {
      toast.success(`${deviceName(session)} déconnecté`)
      setToEnd(null)
      await queryClient.invalidateQueries({ queryKey: sessionKeys.all })
    },
    onError: async (error, session) => {
      if (needsReauth(error)) {
        setToEnd(null)
        setReauth(session)
        setReauthOpen(true)
        return
      }
      toast.error(sessionErrorMessage(error))
      // Already ended elsewhere: close the dialog and show the fresh list.
      if (error instanceof ApiRequestError && error.status === 404) {
        setToEnd(null)
        await queryClient.invalidateQueries({ queryKey: sessionKeys.all })
      }
    },
  })

  const list = sessions.data ?? []

  return (
    <>
      <div>
        {sessions.isPending ? (
          <p className="text-muted-foreground text-sm">Chargement…</p>
        ) : sessions.isError ? (
          <p className="text-destructive text-sm">
            {sessionErrorMessage(sessions.error)}
          </p>
        ) : list.length === 0 ? (
          <p className="text-muted-foreground text-sm">Aucune session.</p>
        ) : (
          <ul className="space-y-1" aria-label="Appareils">
            {list.map((session) => (
              <SessionRow
                key={session.id}
                session={session}
                onEnd={() => setToEnd(session)}
              />
            ))}
          </ul>
        )}
      </div>

      <ReauthSheet
        open={reauthOpen}
        onOpenChange={setReauthOpen}
        email={email}
        purpose="déconnecter un appareil"
        continueLabel="Déconnecter l’appareil"
        continueDescription={`Vous pouvez maintenant déconnecter ${reauth ? deviceName(reauth) : 'l’appareil'}.`}
        continueVariant="danger"
        onContinue={() => {
          setReauthOpen(false)
          if (reauth) end.mutate(reauth)
        }}
      />
      <ConfirmDialog
        open={toEnd !== null}
        onOpenChange={(open) => {
          if (!open) setToEnd(null)
        }}
        title={`Déconnecter ${toEnd ? deviceName(toEnd) : ''} ?`}
        description="Il devra se reconnecter, au plus tard dans 15 minutes."
        confirmLabel="Déconnecter"
        variant="danger"
        loading={end.isPending}
        onConfirm={() => {
          if (toEnd) end.mutate(toEnd)
        }}
      />
    </>
  )
}
