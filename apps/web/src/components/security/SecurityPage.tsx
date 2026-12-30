import { securityState } from '@capi/shared/security'
import {
  SECOND_STEP_TITLE,
  SECURITY_BLOCKS,
  SECURITY_QUESTIONS,
  SECURITY_ROWS,
  SECURITY_WORDS,
} from '@capi/shared/security-list'
import { Button } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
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
import { SettingsButtonRow, SettingsGroup } from '#/components/settings'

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
    title: SECURITY_ROWS.faceId.label,
    description: 'Se connecter avec ton appareil.',
  },
  google: {
    title: 'Google',
    description: 'Google, puis ton appareil ou le mot de passe.',
  },
  second: {
    title: SECOND_STEP_TITLE,
    description: 'Un code après le mot de passe.',
  },
  devices: {
    title: SECURITY_ROWS.devices.label,
    description: 'Où ton compte est ouvert.',
  },
}

/**
 * Réglages › Sécurité (#1644, the owner's « Une question, puis des noms »,
 * 2026-12-29): the one thing to do asked on top, gone once settled, then a
 * line a topic: how I come in, what is connected. Everything else is in the
 * sheet a tap opens.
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
  const sessions = useQuery(sessionsQuery).data

  const show = (sheet: Sheet) => {
    setShown(sheet)
    setOpen(sheet)
  }
  const close = () => setOpen(null)

  const locked = !!dataKey?.hasKey && !dataKey.unlocked
  const onCode = () => (locked ? show('unlock') : setKeySheet(true))
  const question = dataKey && SECURITY_QUESTIONS[securityState(dataKey)]

  return (
    <div className="@container space-y-6">
      <PageHeader title="Sécurité" />

      {question && <Question {...question} onAct={onCode} />}

      <EntryRows
        google={google}
        codeKept={dataKey?.recoveryKey === 'confirmed'}
        show={show}
        onCode={onCode}
      />

      <SettingsGroup label={SECURITY_BLOCKS.connected.label}>
        <SecurityRow
          row="devices"
          block="connected"
          value={sessions && `${sessions.length}`}
          onClick={() => show('devices')}
        />
        <ScriptsRow email={email} />
      </SettingsGroup>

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

/** How I come in: the password, Google, Face ID, the code. */
function EntryRows({
  google,
  codeKept,
  show,
  onCode,
}: {
  google: boolean
  codeKept: boolean
  show: (sheet: Sheet) => void
  onCode: () => void
}) {
  const passkeys = useQuery(passkeysQuery).data
  const secondFactor = useQuery(secondFactorQuery).data
  const identities = useQuery({ ...identitiesQuery, enabled: google }).data
  return (
    <SettingsGroup label={SECURITY_BLOCKS.entry.label}>
      <SecurityRow row="password" onClick={() => show('password')} />
      {google && (
        <SettingsButtonRow
          mark={GoogleIcon}
          title="Google"
          value={
            identities && {
              words:
                identities.length > 0
                  ? SECURITY_WORDS.linked
                  : SECURITY_WORDS.link,
            }
          }
          opens
          onClick={() => show('google')}
        />
      )}
      <SecurityRow
        row="faceId"
        value={
          passkeys &&
          (passkeys.length > 0 ? SECURITY_WORDS.on : SECURITY_WORDS.add)
        }
        onClick={() => show('faceid')}
      />
      <SecurityRow
        row={secondFactor?.totp ? 'totp' : 'email'}
        value={SECURITY_WORDS.on}
        onClick={() => show('second')}
      />
      {/* While none is kept, the question above asks for it. */}
      {codeKept && (
        <SecurityRow
          row="recovery"
          value={SECURITY_WORDS.kept}
          onClick={onCode}
        />
      )}
    </SettingsGroup>
  )
}

/**
 * The one thing to do, as a question (#1644): no code kept, or data closed
 * on this device. Nothing at all once it is settled.
 */
function Question({
  title,
  action,
  onAct,
}: {
  title: string
  action: string
  onAct: () => void
}) {
  return (
    <section
      aria-label="À faire"
      className="card-surface rounded-card space-y-4 p-4"
    >
      <h2 className="text-lg leading-snug font-semibold text-balance">
        {title}
      </h2>
      <Button size="lg" fullWidth onClick={onAct}>
        {action}
      </Button>
    </section>
  )
}
