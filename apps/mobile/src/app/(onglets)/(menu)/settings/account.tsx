import { SETTING_ICONS } from '#/settings/setting-pages'
import { MAX_NAME_LENGTH, memberSince } from '@capi/shared/profile'
import { AtSign, Trash2, User } from 'lucide-react-native'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Platform } from 'react-native'
import { haptic } from '#/lib/haptics'
import { providersQuery, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import {
  AccountDisc,
  saveAccountPhoto,
  useAccountPhoto,
} from '#/settings/AccountDisc'
import { GooglePhotoKey } from '#/settings/GooglePhotoKey'
import { ReadAloudSection } from '#/settings/ReadAloudSection'
import { saveName } from '#/settings/queries'
import { SettingsLink, SettingsSection } from '#/settings/SettingsRows'
import { ThemeSection } from '#/settings/ThemeSection'
import { PHOTO_DISC, PhotoKey } from '#/ui/PhotoKey'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { toast, toastFailed } from '#/ui/Toast'

/**
 * Réglages › Compte: the account's photo on top, a big disc that takes a
 * picture and saves it at once (#1580), « Photo Google » under it where the
 * server knows Google; the name, saved when its field is left, with a toast
 * offering « Annuler »; the email, which cannot be changed; the sign-up
 * date; the theme (#1858, no page of its own); the assistant's answers read
 * aloud (#1677); then « Supprimer le compte », last and alone (#786). The
 * admin account has none: it goes only once nobody else is left (#547).
 */
export default function AccountPage() {
  const theme = useTheme()
  const me = useMe().data
  const saved = me?.name ?? ''
  const [name, setName] = useState(saved)
  const [error, setError] = useState<string | null>(null)
  // Follows the saved name: an undo, another device.
  useEffect(() => setName(saved), [saved])

  async function save(next: string, before: string, undo = false) {
    try {
      await saveName(next)
    } catch {
      haptic.refused()
      toastFailed('Nom pas enregistré, réessaie')
      return setName(before)
    }
    if (undo) return
    haptic.done()
    toast({
      text: 'Nom enregistré',
      action: { label: 'Annuler', run: () => void save(before, next, true) },
    })
  }
  const commit = () => {
    const next = name.trim()
    if (next === '') return setError('Le nom est requis')
    setName(next)
    if (next !== saved) void save(next, saved)
  }
  // The picture just picked, shown while it is sent; undefined: the saved one.
  const [sending, setSending] = useState<string | null | undefined>(undefined)
  const photo = useAccountPhoto()
  const google = useQuery(providersQuery).data?.providers.includes('google')
  const shown = sending === undefined ? photo : sending
  async function savePhoto(next: string | null) {
    setSending(next)
    try {
      await saveAccountPhoto(next)
      haptic.done()
      toast({ text: next ? 'Photo enregistrée' : 'Photo retirée' })
    } catch {
      haptic.refused()
      toastFailed('Photo pas enregistrée, réessaie')
    } finally {
      setSending(undefined)
    }
  }
  if (!me) return null
  return (
    <Screen>
      <PageHeader
        title="Compte"
        icon={SETTING_ICONS.account}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      {/* An admin account holds no data of its own (#704), so no photo. */}
      {me.role !== 'admin' && (
        <PhotoKey
          shown={shown !== null}
          base={theme.background}
          onChange={(next) => void savePhoto(next)}
        >
          <AccountDisc name={me.name} size={PHOTO_DISC} photo={shown} />
        </PhotoKey>
      )}
      {/* The browser build has no way back from Google's page. */}
      {me.role !== 'admin' && google && Platform.OS !== 'web' && (
        <GooglePhotoKey onPicked={(picked) => void savePhoto(picked)} />
      )}
      <SettingsSection>
        <TextField
          icon={User}
          label="Nom"
          value={name}
          error={error}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="name"
          textContentType="name"
          returnKeyType="done"
          onChange={(typed) => {
            setName(typed)
            setError(null)
          }}
          onBlur={commit}
        />
        <TextField icon={AtSign} label="Email" value={me.email} locked />
        <T size={15.5} color={theme.muted} style={{ paddingHorizontal: 16 }}>
          Membre depuis le {memberSince(me.createdAt)}
        </T>
      </SettingsSection>
      <ThemeSection />
      {me.role !== 'admin' && <ReadAloudSection />}
      {me.role !== 'admin' && (
        <SettingsLink
          icon={Trash2}
          color={theme.destructive}
          title="Supprimer le compte"
          to="/settings/danger"
        />
      )}
    </Screen>
  )
}
