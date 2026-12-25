import { Archive, EyeOff, History, RotateCcw } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'

function Fact({
  icon,
  color,
  children,
}: {
  icon: LucideIcon
  color: string
  children: string
}) {
  return (
    <View
      style={{
        minHeight: 56,
        gap: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Disc icon={icon} color={color} />
      <T size={18} style={{ flex: 1 }}>
        {children}
      </T>
    </View>
  )
}

/** What archiving does, before it is done. */
export function ArchivePage({
  busy,
  error,
  onBack,
  onArchive,
}: {
  busy: boolean
  error: string | null
  onBack: () => void
  onArchive: () => void
}) {
  const theme = useTheme()
  return (
    <DetailPage
      title="Archiver le compte"
      back="Retour au compte"
      onBack={onBack}
    >
      <Card style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
        <Fact icon={EyeOff} color={theme.chart2}>
          Retiré des listes et des imports
        </Fact>
        <Fact icon={History} color={theme.chart6}>
          Historique gardé
        </Fact>
        <Fact icon={RotateCcw} color={theme.chart1}>
          Réactivable quand tu veux
        </Fact>
      </Card>
      {error && (
        <T
          size={16}
          weight={500}
          color={theme.destructive}
          accessibilityRole="alert"
          style={{ textAlign: 'center' }}
        >
          {error}
        </T>
      )}
      <Button icon={Archive} label="Archiver" busy={busy} onPress={onArchive} />
    </DetailPage>
  )
}
