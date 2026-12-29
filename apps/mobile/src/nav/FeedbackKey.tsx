import { usePathname } from 'expo-router'
import { MessageCircleWarning } from 'lucide-react-native'
import { useMe } from '#/lib/queries'
import { RoundKey } from '#/ui/RoundKey'
import { tellAbout } from './page-picture'

/**
 * The testers' key (#1687, the owner's choice, 2026-12-29: « en haut, près
 * de la loupe »), on every page; nobody else has it.
 */
export function FeedbackKey() {
  const me = useMe()
  const path = usePathname()
  if (!me.data?.testerSince) return null
  return (
    <RoundKey
      kind="card"
      label="Faire un retour"
      icon={MessageCircleWarning}
      onPress={() => void tellAbout(path)}
    />
  )
}
