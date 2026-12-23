import { PencilLine, StickyNote, Zap } from 'lucide-react-native'
import { ScrollView } from 'react-native'
import { useTheme } from '#/lib/theme'
import type { CategoryDto } from '#/api/types.gen'
import { Card } from '#/ui/Card'
import { SwitchRow, TextRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import type { Draft } from './draft'
import { Recap } from './Recap'

export function OptionsPage({
  draft,
  category,
  error,
  onChange,
}: {
  draft: Draft
  category: CategoryDto | undefined
  error: string | null
  onChange: (change: Partial<Draft>) => void
}) {
  const theme = useTheme()
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        padding: 18,
        paddingTop: 34,
        paddingBottom: 130,
        gap: 16,
      }}
    >
      <Recap draft={draft} category={category} />
      <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
        <TextRow
          icon={PencilLine}
          color={theme.chart1}
          label="Libellé"
          value={draft.label}
          maxLength={200}
          onChange={(label) => onChange({ label })}
        />
        <SwitchRow
          icon={Zap}
          color={theme.chart4}
          label="Exceptionnelle"
          value={draft.isOneOff}
          onChange={(isOneOff) => onChange({ isOneOff })}
        />
        <TextRow
          icon={StickyNote}
          color={theme.chart7}
          label="Note"
          value={draft.note}
          maxLength={500}
          onChange={(note) => onChange({ note })}
        />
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
    </ScrollView>
  )
}
