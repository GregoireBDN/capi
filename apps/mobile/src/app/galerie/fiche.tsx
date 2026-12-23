import { router } from 'expo-router'
import { Bell, PencilLine } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { SaveDock } from '#/ui/KeyboardDock'
import { SwitchRow, TextRow } from '#/ui/SettingRow'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'

/** A form in a half panel: type a name, then swipe it down. */
export default function FormPanel() {
  const theme = useTheme()
  const [name, setName] = useState('')
  const [warned, setWarned] = useState(true)
  const [every, setEvery] = useState('month')
  const letGo = useUnsaved(name !== '')
  const close = () => {
    haptic.done()
    letGo()
    router.back()
  }
  return (
    <Sheet>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 18,
          paddingTop: 30,
          paddingBottom: 170,
          gap: 16,
        }}
      >
        <T size={27} weight={600} accessibilityRole="header">
          Abonnement
        </T>
        <Card style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
          <TextRow
            icon={PencilLine}
            color={theme.chart1}
            label="Nom"
            value={name}
            maxLength={60}
            onChange={setName}
          />
          <SwitchRow
            icon={Bell}
            color={theme.chart2}
            label="Me prévenir"
            value={warned}
            onChange={setWarned}
          />
        </Card>
        <ChoiceTiles
          value={every}
          onChange={setEvery}
          options={[
            { value: 'month', label: 'Mois' },
            { value: 'quarter', label: 'Trimestre' },
            { value: 'year', label: 'Année' },
          ]}
        />
      </ScrollView>
      <SaveDock onSave={close} onDelete={close} />
    </Sheet>
  )
}
