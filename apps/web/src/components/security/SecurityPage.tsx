import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import {
  AsteriskIcon,
  KeyRoundIcon,
  RectangleEllipsisIcon,
  LockKeyholeIcon,
  LockKeyholeOpenIcon,
  MonitorSmartphoneIcon,
  ShieldCheckIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { PageHeader } from '#/components/app-shell'
import { FaceIdIcon, GoogleIcon } from '#/components/auth'
import { GoogleCard, identitiesQuery } from '#/components/oidc'
import {
  dataKeyQuery,
  RecoveryKeySheet,
  UnlockForm,
} from '#/components/data-key'
import { PasskeySheet, passkeysQuery } from '#/components/passkeys'
import { PasskeysCard } from './PasskeysCard'
import { ScriptsRow } from './ScriptsRow'
import { SecurityRow } from './SecurityRow'
import { ChangePasswordCard } from '#/components/profile'
import { SecondStepCard, secondFactorQuery } from '#/components/second-factor'
import { SessionsCard, sessionsQuery } from '#/components/sessions'
import { SettingsSection } from '#/components/settings'
import { StateDisc } from '#/components/shared'

type Sheet =
  | 'unlock'
  | 'password'
  | 'faceid'
  | 'google'
  | 'second'
  | 'key'
  | 'devices'

/** Each row's sheet: its title and one short line. */
const SHEETS: Record<Sheet, { title: string; description: string }> = {
  unlock: {
    title: 'Ouvrir mes données',
    description:
      'Elles sont fermées sur cet appareil. Le mot de passe les ouvre.',
  },
  password: {
    title: 'Mot de passe',
    description: 'Les autres appareils seront déconnectés.',
  },
  faceid: {
    title: 'Face ID',
    description: 'Se connecter sans mot de passe.',
  },
  google: {
    title: 'Google',
    description: 'Google, puis Face ID ou le mot de passe.',
  },
  second: {
    title: 'Deuxième étape',
    description: 'Un code après le mot de passe.',
  },
  key: {
    title: 'Clé de secours',
    description: 'Mot de passe oublié ? Elle seule rouvre vos données.',
  },
  devices: {
    title: 'Appareils',
    description: 'Où votre compte est ouvert.',
  },
}

/**
 * Réglages › Sécurité, « B · La réponse d'abord » (2026-12-06): one card
 * on top says whether anything needs doing, with its one button (data
 * closed on this device, recovery key not kept), then one line per topic
 * with its state as a disc; everything else is in the sheet a tap opens.
 */
export function SecurityPage({
  email,
  google = false,
}: {
  email: string
  /** Sign in with Google is set up on this server (#896). */
  google?: boolean
}) {
  const [open, setOpen] = useState<Sheet | null>(null)
  // Kept while the sheet animates out, so its title doesn't change.
  const [shown, setShown] = useState<Sheet>('password')
  const [keySheet, setKeySheet] = useState(false)
  const dataKey = useQuery(dataKeyQuery).data
  const passkeys = useQuery(passkeysQuery).data
  const secondFactor = useQuery(secondFactorQuery).data
  const sessions = useQuery(sessionsQuery).data
  const identities = useQuery({ ...identitiesQuery, enabled: google }).data
  // Google is the only provider so far (#897 adds Apple).
  const googleLinked = (identities?.length ?? 0) > 0

  const show = (sheet: Sheet) => {
    setShown(sheet)
    setOpen(sheet)
  }
  const close = () => setOpen(null)

  const locked = !!dataKey?.hasKey && !dataKey.unlocked
  const keyToKeep =
    !!dataKey?.hasKey && dataKey.unlocked && dataKey.recoveryKey !== 'confirmed'
  const ways =
    1 + (secondFactor?.totp ? 1 : 0) + ((passkeys?.length ?? 0) > 0 ? 1 : 0)

  return (
    <div className="@container space-y-6">
      <PageHeader title="Sécurité" />

      {dataKey && (
        <Hero
          state={locked ? 'locked' : keyToKeep ? 'key' : 'ok'}
          onAct={() => (locked ? show('unlock') : setKeySheet(true))}
        />
      )}

      <SettingsSection>
        <SecurityRow
          icon={AsteriskIcon}
          title="Mot de passe"
          onClick={() => show('password')}
        />
        <SecurityRow
          icon={FaceIdIcon}
          title="Face ID"
          state={
            passkeys === undefined
              ? undefined
              : passkeys.length > 0
                ? {
                    kind: 'count',
                    count: passkeys.length,
                    label: `${passkeys.length} passkey${passkeys.length > 1 ? 's' : ''}`,
                  }
                : { kind: 'add', label: 'Ajouter' }
          }
          onClick={() => show('faceid')}
        />
        {google && (
          <SecurityRow
            icon={GoogleIcon}
            title="Google"
            state={
              identities === undefined
                ? undefined
                : googleLinked
                  ? { kind: 'on', label: 'Lié' }
                  : { kind: 'add', label: 'Lier' }
            }
            onClick={() => show('google')}
          />
        )}
        <SecurityRow
          icon={RectangleEllipsisIcon}
          title="Deuxième étape"
          state={
            secondFactor
              ? { kind: 'count', count: ways, label: `${ways} moyens` }
              : undefined
          }
          onClick={() => show('second')}
        />
        {dataKey?.hasKey && (
          <SecurityRow
            icon={KeyRoundIcon}
            title="Clé de secours"
            state={
              dataKey.recoveryKey === 'confirmed'
                ? { kind: 'on', label: 'Rangée' }
                : { kind: 'warn', label: 'À ranger' }
            }
            onClick={() => show('key')}
          />
        )}
        <SecurityRow
          icon={MonitorSmartphoneIcon}
          title="Appareils"
          state={
            sessions
              ? {
                  kind: 'count',
                  count: sessions.length,
                  label: `${sessions.length} appareil${sessions.length > 1 ? 's' : ''}`,
                }
              : undefined
          }
          onClick={() => show('devices')}
        />
        <ScriptsRow email={email} />
      </SettingsSection>

      <PasskeySheet
        open={open !== null}
        onOpenChange={(next) => {
          if (!next) close()
        }}
        {...SHEETS[shown]}
      >
        {shown === 'unlock' && <UnlockForm email={email} onDone={close} />}
        {shown === 'password' && (
          <ChangePasswordCard email={email} onDone={close} />
        )}
        {shown === 'faceid' && <PasskeysCard email={email} />}
        {shown === 'google' && <GoogleCard email={email} />}
        {shown === 'second' && <SecondStepCard email={email} />}
        {shown === 'key' && (
          <KeyPanel
            state={dataKey?.recoveryKey ?? 'none'}
            locked={locked}
            onNew={() => {
              close()
              setKeySheet(true)
            }}
            onUnlock={() => show('unlock')}
          />
        )}
        {shown === 'devices' && <SessionsCard email={email} />}
      </PasskeySheet>
      <RecoveryKeySheet
        open={keySheet}
        onOpenChange={setKeySheet}
        email={email}
      />
    </div>
  )
}

const HERO = {
  ok: {
    icon: <ShieldCheckIcon />,
    tone: 'bg-success/15 text-success',
    title: 'Tout est en ordre',
    action: null,
  },
  locked: {
    icon: <LockKeyholeIcon />,
    tone: 'bg-warning/15 text-warning',
    title: 'Données fermées ici',
    action: { icon: <LockKeyholeOpenIcon />, label: 'Ouvrir' },
  },
  key: {
    icon: <KeyRoundIcon />,
    tone: 'bg-warning/15 text-warning',
    title: 'Clé de secours à ranger',
    action: { icon: <KeyRoundIcon />, label: 'Ranger ma clé' },
  },
} as const

// PROTO #1097 (not to merge): ?v=A|B|C and ?hs=ok|key|locked pick a look.
function useProto(): { v: string; hs: string | null } {
  const [p, setP] = useState({ v: 'A', hs: null as string | null })
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    setP({ v: q.get('v') ?? 'A', hs: q.get('hs') })
  }, [])
  return p
}

const SOLID = {
  ok: 'bg-success text-success-foreground',
  locked: 'bg-warning text-warning-foreground',
  key: 'bg-warning text-warning-foreground',
} as const

function Hero({
  state: realState,
  onAct,
}: {
  state: keyof typeof HERO
  onAct: () => void
}) {
  const proto = useProto()
  const state = (proto.hs as keyof typeof HERO | null) ?? realState
  const hero = HERO[state]
  const button = hero.action && (
    <Button size="lg" fullWidth onClick={onAct}>
      {hero.action.icon}
      {hero.action.label}
    </Button>
  )
  if (proto.v === 'B')
    return (
      <section
        aria-label="État"
        className="mx-auto w-full max-w-md space-y-4 px-1 pb-2"
      >
        <div className="flex items-center gap-4">
          <span
            aria-hidden
            className={cn(
              'grid size-14 shrink-0 place-items-center rounded-full [&_svg]:size-7',
              SOLID[state],
            )}
          >
            {hero.icon}
          </span>
          <p className="min-w-0 text-[1.3rem] leading-tight font-semibold text-balance">
            {hero.title}
          </p>
        </div>
        {button}
      </section>
    )
  if (proto.v === 'C')
    return (
      <section
        aria-label="État"
        className="mx-auto w-full max-w-md space-y-3 px-1 pb-2"
      >
        <div className="flex items-end gap-3">
          <p className="font-figure text-[52px] leading-none">
            {state === 'ok' ? '5 sur 5' : '4 sur 5'}
          </p>
          <span
            aria-hidden
            className={cn(
              'mb-1 grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-5',
              SOLID[state],
            )}
          >
            {hero.icon}
          </span>
        </div>
        <p className="text-muted-foreground text-base font-medium">
          {state === 'ok' ? 'Tout est en ordre' : hero.title}
        </p>
        {button}
      </section>
    )
  return (
    <section
      aria-label="État"
      className="mx-auto flex w-full max-w-md flex-col items-center gap-3 px-4 pt-2 pb-4 text-center"
    >
      <span
        aria-hidden
        className={cn(
          'relative grid size-20 place-items-center rounded-full shadow-glass-md [&_svg]:size-10',
          SOLID[state],
        )}
      >
        {hero.icon}
      </span>
      <p className="text-[1.3rem] font-semibold">{hero.title}</p>
      {button}
    </section>
  )
}

/** The « Clé de secours » sheet: kept or not, and a new one. */
function KeyPanel({
  state,
  locked,
  onNew,
  onUnlock,
}: {
  state: 'none' | 'unconfirmed' | 'confirmed'
  locked: boolean
  onNew: () => void
  onUnlock: () => void
}): ReactNode {
  return (
    <>
      <div className="flex min-h-12 items-center gap-2.5 px-1">
        <span
          aria-hidden
          className="bg-chart-4 grid size-9 shrink-0 place-items-center rounded-full text-white [&_svg]:size-5"
        >
          <KeyRoundIcon />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {state === 'confirmed' ? 'Rangée' : 'À ranger'}
        </span>
        <StateDisc
          state={
            state === 'confirmed'
              ? { kind: 'on', label: 'Rangée' }
              : { kind: 'warn', label: 'À ranger' }
          }
        />
      </div>
      {locked ? (
        <Button size="lg" fullWidth onClick={onUnlock}>
          <LockKeyholeOpenIcon />
          Ouvrir mes données d’abord
        </Button>
      ) : (
        <Button
          size="lg"
          fullWidth
          variant={state === 'confirmed' ? 'secondary' : 'primary'}
          onClick={onNew}
        >
          <KeyRoundIcon />
          {state === 'confirmed' ? 'Nouvelle clé' : 'Ranger ma clé'}
        </Button>
      )}
    </>
  )
}
