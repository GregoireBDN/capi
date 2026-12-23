import { router } from 'expo-router'
import { CalendarDays, Euro, SlidersHorizontal } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView } from 'react-native'
import { haptic } from '#/lib/haptics'
import { EmptyState } from '#/ui/EmptyState'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet } from '#/ui/Sheet'
import { StepDock } from '#/ui/StepDock'

const STEPS = [
  { label: 'Montant', icon: Euro },
  { label: 'Jour', icon: CalendarDays },
  { label: 'Réglages', icon: SlidersHorizontal },
]

/** Pages in one panel, which keeps its height. */
export default function StepsPanel() {
  const [step, setStep] = useState(0)
  const turn = (next: number) => {
    haptic.open()
    setStep(next)
  }
  return (
    <Sheet>
      <PanelPages step={step} onStep={turn}>
        {STEPS.map(({ label, icon }) => (
          <ScrollView
            key={label}
            contentContainerStyle={{ padding: 18, paddingTop: 34 }}
          >
            <EmptyState icon={icon} title={label} />
          </ScrollView>
        ))}
      </PanelPages>
      <StepDock
        steps={STEPS}
        step={step}
        ready
        busy={false}
        doneLabel="Fermer"
        onStep={turn}
        onNext={() => {
          if (step < STEPS.length - 1) return turn(step + 1)
          haptic.done()
          router.back()
        }}
      />
    </Sheet>
  )
}
