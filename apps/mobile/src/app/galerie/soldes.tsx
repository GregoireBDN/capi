import { router } from 'expo-router'
import { Check, ChevronRight, PiggyBank, Wallet } from 'lucide-react-native'
import { useState } from 'react'
import { MoneyForm } from '#/amount/MoneyForm'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Sheet } from '#/ui/Sheet'

/** One amount after the other (#1635): a badge each, ✓ once typed. */
export default function WalkPanel() {
  const theme = useTheme()
  const [typed, setTyped] = useState(['1200', '', ''])
  const [at, setAt] = useState(1)
  const things = [
    { id: 'a', name: 'Livret A', icon: PiggyBank, color: theme.chart2 },
    { id: 'b', name: 'Livret jeune', icon: PiggyBank, color: theme.chart2 },
    { id: 'c', name: 'Compte joint', icon: Wallet, color: theme.chart1 },
  ]
  const last = at === things.length - 1
  return (
    <Sheet>
      <MoneyForm
        badge={things[at]}
        walk={{
          badges: things.map((thing, index) => ({
            ...thing,
            done: typed[index] !== '',
          })),
          current: at,
          onGo: setAt,
        }}
        name={things[at].name}
        gesture="Solde d’aujourd’hui"
        facts={[{ label: 'Le 28 nov.', value: '1 540 €' }]}
        amount={{
          label: 'Solde',
          value: typed[at],
          onChange: (value) => setTyped(typed.with(at, value)),
        }}
        refusal={null}
        save={{
          icon: last ? Check : ChevronRight,
          label: last ? 'Enregistrer' : 'Suivant',
          onSave: () => {
            haptic.key()
            if (last) router.back()
            else setAt(at + 1)
          },
        }}
      />
    </Sheet>
  )
}
