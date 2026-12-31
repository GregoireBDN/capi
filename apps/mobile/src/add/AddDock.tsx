import {
  CalendarDays,
  Euro,
  LayoutGrid,
  Search,
  SlidersHorizontal,
} from 'lucide-react-native'
import { deep, useTheme } from '#/lib/theme'
import { DockFade } from '#/ui/DockFade'
import { Press } from '#/ui/Press'
import { StepDock } from '#/ui/StepDock'
import { T } from '#/ui/T'

const STEPS = [
  { label: 'Montant', icon: Euro },
  { label: 'Jour et compte', icon: CalendarDays },
  { label: 'Réglages', icon: SlidersHorizontal },
]
export const LAST_STEP = STEPS.length - 1

/** The steps of an expense, and every category a tap away on the first. */
export function AddDock({
  step,
  ready,
  busy,
  showAll,
  moneyIn,
  onToggleAll,
  onStep,
  onNext,
}: {
  step: number
  /** The amount and the category are there. */
  ready: boolean
  busy: boolean
  showAll: boolean
  /** Every category is there already: the key searches among them. */
  moneyIn: boolean
  onToggleAll: () => void
  onStep: (step: number) => void
  onNext: () => void
}) {
  const theme = useTheme()
  const Icon = moneyIn && !showAll ? Search : LayoutGrid
  const name = moneyIn ? 'Rechercher une catégorie' : 'Toutes les catégories'
  return (
    <StepDock
      steps={STEPS}
      step={step}
      ready={ready}
      busy={busy}
      doneLabel="Ajouter"
      onStep={onStep}
      onNext={onNext}
      above={
        step === 0 && (
          <>
            <DockFade />
            <Press
              sink={0.98}
              onPress={onToggleAll}
              // The bar's height, full deep blue, as on the web (the owner's
              // « Bleu nuit », #1834): neither a white category nor the blue
              // of the chosen one.
              style={{
                minHeight: 60,
                borderRadius: 30,
                paddingHorizontal: 14,
                flexDirection: 'row',
                gap: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: deep(theme.primary),
              }}
            >
              <Icon size={20} color="#ffffff" />
              <T size={17} weight={600} color="#ffffff">
                {showAll ? 'Mes raccourcis' : name}
              </T>
            </Press>
          </>
        )
      }
    />
  )
}
