import { MAX_NAME_LENGTH, memberSince } from '@capi/shared/profile'
import { Input } from '@capi/ui'
import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'
import { profileControllerUpdate } from '#/api'
import type { UserDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { AccountPhoto } from '#/components/profile'
import type { GooglePhotoOutcome } from '#/components/profile'
import { Trash2Icon } from 'lucide-react'
import { isAdminAccount } from '#/lib/admin-account'
import { useAuth } from '#/lib/auth-context'
import { ROUTES } from '#/lib/routes'
import {
  SettingsFieldRow,
  SettingsGroup,
  SettingsLinkRow,
} from './SettingsList'

/**
 * Compte (#300): the account's photo on top, a big disc that takes a
 * picture (#1580, `AccountPhoto`); the name edited in place and saved when the field is left
 * (or on Enter), with a toast offering « Annuler »; the email as text (it
 * cannot be changed); the sign-up date as one line; then « Supprimer le
 * compte », last and alone, where the owner looks for it (#786). The admin
 * account has none: it goes only once nobody else is left (#547). On the
 * phone each label sits above its value, so the email keeps one line.
 */
export function AccountSettings({
  user,
  google = false,
  photoOutcome,
  onPhotoOutcomeRead,
}: {
  user: UserDto
  /** This server knows Google: « Photo Google » shows under the disc. */
  google?: boolean
  /** Back from Google with its picture, or without (#1580). */
  photoOutcome?: GooglePhotoOutcome
  onPhotoOutcomeRead?: () => void
}) {
  const { refresh } = useAuth()
  const nameId = useId()
  const errorId = useId()
  const [name, setName] = useState(user.name)
  const [error, setError] = useState<string | null>(null)
  const saving = useRef(false)

  // Follows the saved name (an undo, another tab).
  useEffect(() => setName(user.name), [user.name])

  async function save(next: string, previous: string, undo = false) {
    saving.current = true
    const res = await profileControllerUpdate({
      body: { name: next },
      throwOnError: false,
    })
    saving.current = false
    if (res.error) {
      toast.error('Impossible d’enregistrer le nom')
      setName(previous)
      return
    }
    await refresh()
    if (undo) return
    toast.success('Nom enregistré', {
      action: {
        label: 'Annuler',
        onClick: () => void save(previous, next, true),
      },
    })
  }

  function commit() {
    const next = name.trim()
    if (next === '') {
      setError('Le nom est requis')
      return
    }
    setError(null)
    if (next !== name) setName(next)
    if (next === user.name || saving.current) return
    void save(next, user.name)
  }

  return (
    <div className="@container space-y-6">
      <PageHeader title="Compte" />

      {/* An admin account holds no data of its own (#704), so no photo. */}
      {!isAdminAccount(user) && (
        <div className="flex justify-center">
          <AccountPhoto
            user={user}
            google={google}
            outcome={photoOutcome}
            onOutcomeRead={onPhotoOutcomeRead}
          />
        </div>
      )}

      <div className="space-y-2">
        <SettingsGroup>
          <SettingsFieldRow label="Nom" htmlFor={nameId}>
            <Input
              id={nameId}
              type="text"
              autoComplete="name"
              enterKeyHint="done"
              maxLength={MAX_NAME_LENGTH}
              value={name}
              aria-invalid={error !== null}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => {
                setName(event.target.value)
                if (error) setError(null)
              }}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  event.currentTarget.blur()
                }
                if (event.key === 'Escape') {
                  setName(user.name)
                  setError(null)
                }
              }}
              className="min-h-[44px] min-w-0 @md:flex-1"
            />
          </SettingsFieldRow>
          <SettingsFieldRow label="Email">
            <EmailText email={user.email} />
          </SettingsFieldRow>
        </SettingsGroup>
        {error && (
          <p
            id={errorId}
            role="alert"
            className="text-destructive px-3 text-sm"
          >
            {error}
          </p>
        )}
        <p className="text-muted-foreground px-3 text-xs">
          Membre depuis le {memberSince(user.createdAt)}.
        </p>
      </div>

      {!isAdminAccount(user) && (
        <SettingsGroup label="Supprimer le compte">
          <SettingsLinkRow
            to={ROUTES.settingsDanger}
            icon={Trash2Icon}
            tone="danger"
            title="Supprimer le compte"
          />
        </SettingsGroup>
      )}
    </div>
  )
}

/**
 * The email, which may wrap after its `@` and nowhere else (#325): each part
 * stays on one line, cut with « … » if it alone is wider than the row.
 */
function EmailText({ email }: { email: string }) {
  const at = email.lastIndexOf('@')
  const parts = at > 0 ? [email.slice(0, at + 1), email.slice(at + 1)] : [email]
  return (
    <span className="text-muted-foreground min-w-0 @md:flex-1">
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && <wbr />}
          <span className="inline-block max-w-full truncate align-bottom">
            {part}
          </span>
        </Fragment>
      ))}
    </span>
  )
}
