import {
  secondStepWays,
  SECURITY_WORDS,
  securityScore,
  securityState,
} from '@capi/shared/security'
import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import {
  AsteriskIcon,
  ChevronLeftIcon,
  KeyRoundIcon,
  RectangleEllipsisIcon,
  LockKeyholeIcon,
  LockKeyholeOpenIcon,
  MonitorSmartphoneIcon,
  ShieldCheckIcon,
} from 'lucide-react'
import { useState } from 'react'
import { PageHeader } from '#/components/app-shell'
import { GoogleIcon } from '#/components/auth'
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

type Sheet = 'unlock' | 'password' | 'faceid' | 'google' | 'second' | 'devices'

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
    title: 'Double authentification',
    description: 'Un code après le mot de passe.',
  },
  devices: {
    title: 'Appareils',
    description: 'Où votre compte est ouvert.',
  },
}

/**
 * Réglages › Sécurité, « B · La réponse d'abord » (2026-12-06): the top
 * (flat on the page since #1097, « 4 sur 5 ») says whether anything needs doing, with its one button (data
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
  const ways = secondStepWays(!!secondFactor?.totp, passkeys?.length ?? 0)

  return (
    <div className="@container space-y-6">
      <PageHeader title="Sécurité" />

      {dataKey && (
        <Hero
          state={securityState(dataKey)}
          score={securityScore(dataKey)}
          onAct={() => (locked ? show('unlock') : setKeySheet(true))}
        />
      )}

      <SettingsSection>
        <SecurityRow
          icon={AsteriskIcon}
          title="Mot de passe"
          onClick={() => show('password')}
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
          title="Double authentification"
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
            title="Code de secours"
            state={
              dataKey.recoveryKey === 'confirmed'
                ? { kind: 'on', label: 'Gardé' }
                : { kind: 'warn', label: 'À garder' }
            }
            onClick={() => (locked ? show('unlock') : setKeySheet(true))}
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
        {shown === 'faceid' && (
          <>
            <Button
              variant="secondary"
              link
              size="sm"
              className="touch-hitbox -ml-1"
              iconStart={<ChevronLeftIcon />}
              onClick={() => show('second')}
            >
              Double authentification
            </Button>
            <PasskeysCard email={email} />
          </>
        )}
        {shown === 'google' && <GoogleCard email={email} />}
        {shown === 'second' && (
          <SecondStepCard email={email} onFaceId={() => show('faceid')} />
        )}
        {shown === 'devices' && <SessionsCard email={email} />}
      </PasskeySheet>
      <RecoveryKeySheet
        open={keySheet}
        onOpenChange={setKeySheet}
        email={email}
        replaces={dataKey?.recoveryKey === 'confirmed'}
      />
    </div>
  )
}

const HERO = {
  ok: {
    icon: <ShieldCheckIcon />,
    title: SECURITY_WORDS.ok,
    action: null,
  },
  locked: {
    icon: <LockKeyholeIcon />,
    title: SECURITY_WORDS.locked,
    action: { icon: <LockKeyholeOpenIcon />, label: 'Ouvrir' },
  },
  key: {
    icon: <KeyRoundIcon />,
    title: SECURITY_WORDS.key,
    action: { icon: <KeyRoundIcon />, label: 'Garder mon code' },
  },
} as const

/** The state's badge, a solid colour so it reads on the page. */
const SOLID = {
  ok: 'bg-success text-success-foreground',
  locked: 'bg-warning text-warning-foreground',
  key: 'bg-warning text-warning-foreground',
} as const

/**
 * The answer first, flat on the page like the top of every screen in
 * direction E, the owner's « C · Grand chiffre » (#1097, 2026-12-18): how
 * many safeguards are in place as the big figure (« 4 sur 5 ») with the
 * state's badge beside it, the words under it, then the one button when
 * something is to do; only the rows below are cards.
 */
function Hero({
  state,
  score,
  onAct,
}: {
  state: keyof typeof HERO
  score: { done: number; total: number }
  onAct: () => void
}) {
  const hero = HERO[state]
  return (
    <section
      aria-label="État"
      className="mx-auto w-full max-w-md space-y-3 px-1 pb-2"
    >
      <div className="flex items-end gap-3">
        <p className="font-figure text-[52px] leading-none whitespace-nowrap">
          {score.done} sur {score.total}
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
        {hero.title}
      </p>
      {hero.action && (
        <Button size="lg" fullWidth onClick={onAct}>
          {hero.action.icon}
          {hero.action.label}
        </Button>
      )}
    </section>
  )
}
