import { MAX_NAME_LENGTH, memberSince } from '@capi/shared/profile'
import { THEME_TITLE } from '@capi/shared/settings-list'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@capi/ui'
import { useEffect, useId, useRef, useState } from 'react'
import { toast } from '#/lib/toast'
import { profileControllerUpdate } from '#/api'
import type { UserDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { AccountPhoto } from '#/components/profile'
import type { GooglePhotoOutcome } from '#/components/profile'
import { SectionTitle } from '#/components/shared'
import { AtSignIcon, UserIcon } from 'lucide-react'
import { isAdminAccount } from '#/lib/admin-account'
import { useAuth } from '#/lib/auth-context'
import { ROUTES } from '#/lib/routes'
import { ReadAloudSetting } from './ReadAloudSetting'
import { SettingsGroup, SettingsLinkRow } from './SettingsList'
import { SkyPicker } from './sky/SkyPicker'

/**
 * One line of the account: 44px at least, its icon 20px, and the flat fill
 * of the app's fields even once filled (#1583), lit only while typed in.
 */
const LINE = [
  'h-auto min-h-[52px] gap-1 px-4 [&_svg]:size-5',
  'not-has-[input:focus-visible]:not-has-[[aria-invalid=true]]:bg-glass-fill!',
  'not-has-[input:focus-visible]:not-has-[[aria-invalid=true]]:shadow-none!',
].join(' ')

/**
 * Compte (#300): the account's photo on top, a big disc that takes a
 * picture (#1580, `AccountPhoto`), « Photo Google » under it where the
 * server knows Google; the name edited in place and saved when
 * the field is left (or on Enter), with a toast offering « Annuler »; the
 * email, locked (it cannot be changed); the sign-up date as one line; the
 * theme, a sky where the sun is pushed (#1858, no page of its own); the
 * assistant's answers read aloud (#1677, `ReadAloudSetting`); then
 * « Supprimer le compte », last and alone, where the owner looks for it
 * (#786). The admin account has none: it goes only once nobody else is left
 * (#547). The two lines are fields of their own on the page, icon first,
 * like the app's (#1583): never a field inside a card.
 */
export function AccountSettings({
  user,
  google = false,
  theme = true,
  photoOutcome,
  onPhotoOutcomeRead,
}: {
  user: UserDto
  /** This server knows Google: « Photo Google » shows under the disc. */
  google?: boolean
  /** The theme is chosen here; the admin site has it on its own Réglages. */
  theme?: boolean
  /** Back from Google with its picture, or without (#1580). */
  photoOutcome?: GooglePhotoOutcome
  onPhotoOutcomeRead?: () => void
}) {
  const { refresh } = useAuth()
  const nameId = useId()
  const errorId = useId()
  const themeId = useId()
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
      toast.error('Nom pas enregistré, réessayez')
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
        <InputGroup className={LINE}>
          <InputGroupAddon className="pl-0">
            <UserIcon />
          </InputGroupAddon>
          <InputGroupInput
            id={nameId}
            type="text"
            aria-label="Nom"
            placeholder="Nom"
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
            className="text-[16px] font-medium"
          />
        </InputGroup>
        {/* Locked: text in the same box, not a field (nothing to touch). */}
        <InputGroup className={LINE} aria-label="Email">
          <InputGroupAddon className="pl-0">
            <AtSignIcon />
          </InputGroupAddon>
          <span className="text-muted-foreground min-w-0 flex-1 truncate pr-3 pl-1.5 text-[16px]">
            {user.email}
          </span>
        </InputGroup>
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

      {theme && (
        <section aria-labelledby={themeId}>
          <SectionTitle id={themeId} title={THEME_TITLE} />
          <SkyPicker labelledBy={themeId} />
        </section>
      )}

      {!isAdminAccount(user) && <ReadAloudSetting />}

      {!isAdminAccount(user) && (
        <SettingsGroup label="Supprimer le compte">
          <SettingsLinkRow
            to={ROUTES.settingsDanger}
            glyph="trash"
            tone="red"
            title="Supprimer le compte"
          />
        </SettingsGroup>
      )}
    </div>
  )
}
