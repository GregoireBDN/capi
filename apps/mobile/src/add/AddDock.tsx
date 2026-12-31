import {
  CalendarDays,
  Euro,
  LayoutGrid,
  Search,
  SlidersHorizontal,
} from 'lucide-react-native'
import { View } from 'react-native'
import { mix, useTheme } from '#/lib/theme'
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
          <View
            style={{
              padding: 6,
              borderRadius: 31,
              backgroundColor: theme.panelCard,
              boxShadow: theme.floating,
            }}
          >
            <Press
              sink={0.98}
              onPress={onToggleAll}
              style={{
                minHeight: 50,
                borderRadius: 25,
                flexDirection: 'row',
                gap: 10,
                alignItems: 'center',
                justifyContent: 'center',
                // Blue, as on the web: never taken for a category (#1834).
                backgroundColor: mix(theme.primary, theme.panelCard, 0.22),
              }}
            >
              <Icon size={19} color={theme.primary} />
              <T size={17} weight={600} color={theme.primary}>
                {showAll ? 'Mes raccourcis' : name}
              </T>
            </Press>
          </View>
        )
      }
    />
  )
}
