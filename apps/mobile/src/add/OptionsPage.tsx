import { PencilLine, StickyNote, Zap } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { ScrollView, Switch, TextInput, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import type { CategoryDto } from '#/api/types.gen'
import { Disc } from '#/ui/Disc'
import { face, T } from '#/ui/T'
import { Card } from './Card'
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
  const field = {
    flex: 1,
    height: 56,
    fontSize: 17,
    fontFamily: face(400),
    color: theme.foreground,
  }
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
        <Row icon={PencilLine} color={theme.chart1}>
          <TextInput
            accessibilityLabel="Libellé"
            placeholder="Libellé"
            placeholderTextColor={theme.panelMuted}
            value={draft.label}
            maxLength={200}
            returnKeyType="done"
            onChangeText={(label) => onChange({ label })}
            style={field}
          />
        </Row>
        <Row icon={Zap} color={theme.chart4}>
          <T size={17} style={{ flex: 1 }}>
            Exceptionnelle
          </T>
          <Switch
            accessibilityLabel="Exceptionnelle"
            value={draft.isOneOff}
            trackColor={{ true: theme.primary }}
            // React Native puts it at the top of its row by itself.
            style={{ alignSelf: 'center' }}
            onValueChange={(isOneOff) => {
              haptic.key()
              onChange({ isOneOff })
            }}
          />
        </Row>
        <Row icon={StickyNote} color={theme.chart7}>
          <TextInput
            accessibilityLabel="Note"
            placeholder="Note"
            placeholderTextColor={theme.panelMuted}
            value={draft.note}
            maxLength={500}
            returnKeyType="done"
            onChangeText={(note) => onChange({ note })}
            style={field}
          />
        </Row>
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

function Row({
  icon,
  color,
  children,
}: {
  icon: LucideIcon
  color: string
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
      }}
    >
      <Disc icon={icon} color={color} base={theme.panelCard} />
      {children}
    </View>
  )
}
