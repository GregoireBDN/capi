import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Columns3 } from 'lucide-react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { formatsQuery } from './queries'

/**
 * « Formats enregistrés » and their count, once a file no reader knew was
 * given its format (#431): opens their half panel. Nothing without one.
 */
export function SavedFormatsRow() {
  const theme = useTheme()
  const formats = useQuery(formatsQuery)
  const count = formats.data?.length ?? 0
  if (count === 0) return null
  return (
    <Row
      card
      leading={<Disc icon={Columns3} color={theme.primary} />}
      title="Formats enregistrés"
      amount={String(count)}
      onPress={() => {
        haptic.open()
        router.push('/formats')
      }}
    />
  )
}
