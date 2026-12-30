import { ADMIN_ELSEWHERE_LABEL } from '@capi/shared/admin-site'
import type { AdminElsewhere as Refusal } from '@capi/shared/admin-site'
import { Crown } from 'lucide-react-native'
import { Linking } from 'react-native'
import { Button } from '#/ui/Button'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'

/**
 * The admin account at the app's sign-in (#1764), as on the web: it opens on
 * its own site only, so the form gives way to the key that leads there.
 */
export function AdminElsewhere({
  link,
  onBack,
}: Refusal & { onBack: () => void }) {
  return (
    <>
      <T
        size={22}
        weight={600}
        accessibilityRole="header"
        style={{ textAlign: 'center' }}
      >
        {ADMIN_ELSEWHERE_LABEL}
      </T>
      {link && (
        <Button
          icon={Crown}
          label="Ouvrir Capi Admin"
          onPress={() => void Linking.openURL(link).catch(() => undefined)}
        />
      )}
      <TextLink label="Changer de compte" onPress={onBack} />
    </>
  )
}
