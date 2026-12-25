import { MAX_NAME_LENGTH, memberSince } from '@capi/shared/profile'
import { AtSign, Trash2, User } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { haptic } from '#/lib/haptics'
import { useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { saveName } from '#/settings/queries'
import { SettingsLink, SettingsSection } from '#/settings/SettingsRows'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { toast } from '#/ui/Toast'

/**
 * Réglages › Compte: the name, saved when its field is left, with a toast
 * offering « Annuler »; the email, which cannot be changed; the sign-up
 * date; then « Supprimer le compte », last and alone (#786). The admin
 * account has none: it goes only once nobody else is left (#547).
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
      toast({ text: 'Nom pas enregistré, réessaie' })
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
  if (!me) return null
  return (
    <Screen>
      <PageHeader
        title="Compte"
        icon={User}
        back={{ label: 'Réglages', href: '/settings' }}
      />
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
