import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import {
  AsteriskIcon,
  ChevronRightIcon,
  KeyRoundIcon,
  RectangleEllipsisIcon,
  LockKeyholeIcon,
  LockKeyholeOpenIcon,
  MonitorSmartphoneIcon,
  ShieldCheckIcon,
} from 'lucide-react'
import type { ComponentType, ReactNode } from 'react'
import { useState } from 'react'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { FaceIdIcon } from '#/components/auth/FaceIdIcon'
import type { OidcProvider } from '#/api/types.gen'
import {
  OIDC_BRANDS,
  isOidcProvider,
  orderedProviders,
} from '#/components/auth/oidc-brands'
import { OidcCard } from '#/components/oidc/OidcCard'
import { identitiesQuery } from '#/components/oidc/queries'
import { dataKeyQuery } from '#/components/data-key/queries'
import { RecoveryKeySheet } from '#/components/data-key/RecoveryKeySheet'
import { UnlockForm } from '#/components/data-key/UnlockForm'
import { PasskeySheet } from '#/components/passkeys/PasskeySheet'
import { PasskeysCard } from '#/components/passkeys/PasskeysCard'
import { passkeysQuery } from '#/components/passkeys/queries'
import { ChangePasswordCard } from '#/components/profile/ChangePasswordCard'
import { SecondStepCard } from '#/components/second-factor/SecondStepCard'
import { secondFactorQuery } from '#/components/second-factor/queries'
import { SessionsCard } from '#/components/sessions/SessionsCard'
import { sessionsQuery } from '#/components/sessions/queries'
import {
  SettingsIcon,
  SettingsSection,
} from '#/components/settings/SettingsList'
import { StateDisc } from './StateDisc'
import type { DiscState } from './StateDisc'

type Sheet =
  | 'unlock'
  | 'password'
  | 'faceid'
  | OidcProvider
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
  apple: {
    title: 'Apple',
    description: 'Apple, puis Face ID ou le mot de passe.',
  },
  microsoft: {
    title: 'Microsoft',
    description: 'Microsoft, puis Face ID ou le mot de passe.',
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
  providers = [],
}: {
  email: string
  /** The outside accounts this server signs in with (#896, #897). */
  providers?: readonly OidcProvider[]
}) {
  const [open, setOpen] = useState<Sheet | null>(null)
  // Kept while the sheet animates out, so its title doesn't change.
  const [shown, setShown] = useState<Sheet>('password')
  const [keySheet, setKeySheet] = useState(false)
  const dataKey = useQuery(dataKeyQuery).data
  const passkeys = useQuery(passkeysQuery).data
  const secondFactor = useQuery(secondFactorQuery).data
  const sessions = useQuery(sessionsQuery).data
  const outside = orderedProviders(providers)
  const identities = useQuery({
    ...identitiesQuery,
    enabled: outside.length > 0,
  }).data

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
        <Row
          icon={AsteriskIcon}
          title="Mot de passe"
          onClick={() => show('password')}
        />
        <Row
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
        {outside.map((provider) => (
          <Row
            key={provider}
            icon={OIDC_BRANDS[provider].Icon}
            title={OIDC_BRANDS[provider].name}
            state={
              identities === undefined
                ? undefined
                : identities.some((row) => row.provider === provider)
                  ? { kind: 'on', label: 'Lié' }
                  : { kind: 'add', label: 'Lier' }
            }
            onClick={() => show(provider)}
          />
        ))}
        <Row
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
          <Row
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
        <Row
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
        {isOidcProvider(shown) && (
          <OidcCard key={shown} provider={shown} email={email} />
        )}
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
    tone: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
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

/** The answer first: all good, or the one thing to do and its button. */
function Hero({
  state,
  onAct,
}: {
  state: keyof typeof HERO
  onAct: () => void
}) {
  const hero = HERO[state]
  return (
    <section
      aria-label="État"
      className="glass-card rounded-card flex flex-col items-center gap-3 px-4 py-6 text-center"
    >
      <span
        aria-hidden
        className={cn(
          'grid size-16 place-items-center rounded-full [&_svg]:size-8',
          hero.tone,
        )}
      >
        {hero.icon}
      </span>
      <p className="text-lg font-semibold">{hero.title}</p>
      {hero.action && (
        <Button size="lg" fullWidth onClick={onAct}>
          {hero.action.icon}
          {hero.action.label}
        </Button>
      )}
    </section>
  )
}

/** One topic: its icon, its name, its state as a disc, a chevron. */
function Row({
  icon,
  title,
  state,
  onClick,
}: {
  icon: ComponentType
  title: string
  state?: DiscState
  onClick: () => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring/50 flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
      >
        <SettingsIcon icon={icon} tone="primary" />
        <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
        {state && <StateDisc state={state} />}
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </button>
    </li>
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
