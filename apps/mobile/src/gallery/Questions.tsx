import { MODULE_GLYPHS } from '@capi/shared/module-settings'
import { MODULES } from '@capi/shared/modules'
import { categoryQuestion, QUESTIONS } from '@capi/shared/questions'
import { View } from 'react-native'
import type { Asked } from '#/lib/ask'
import { ask } from '#/lib/ask'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { AskCard } from '#/ui/AskWindow'
import { Button } from '#/ui/Button'
import { Shown } from './Frame'

const nothing = () => undefined

function examples(theme: Theme): Record<string, Asked> {
  const gifts = {
    name: 'Cadeaux',
    icon: categoryIcon('gift'),
    color: theme.chart4,
  }
  const leisure = {
    name: 'Loisirs',
    icon: categoryIcon('gamepad-2'),
    color: theme.chart5,
  }
  const used = { transactions: 153, rules: 2, budgets: 1, recurringItems: 0 }
  const { question, count } = categoryQuestion(gifts.name, used, true)
  const move = {
    from: gifts,
    count: count ?? 0,
    label: 'Déplacer vers',
    onChoose: nothing,
  }
  return {
    Supprimer: { question: QUESTIONS.operation(), run: nothing },
    'Avec une ligne': {
      question: QUESTIONS.envelope('Vacances'),
      run: nothing,
    },
    'Sa propre icône': {
      question: QUESTIONS.category(gifts.name),
      look: gifts,
      run: nothing,
    },
    'Où va son contenu': {
      question,
      move: { ...move, to: null },
      run: nothing,
    },
    'Un endroit choisi': {
      question,
      move: { ...move, to: leisure },
      run: nothing,
    },
    'Ce qui part avec': {
      question: QUESTIONS.moduleOff('Placements'),
      taken: {
        label: 'S’éteint aussi',
        parts: (['pea', 'life-insurance', 'crypto'] as const).map((id) => ({
          glyph: MODULE_GLYPHS[id],
          name: MODULES[id].label,
        })),
      },
      run: nothing,
    },
    Arrêter: { question: QUESTIONS.leaveSharedBudget('Alex'), run: nothing },
    'Rien de perdu': { question: QUESTIONS.signOut(), run: nothing },
  }
}

/** Each question still, and its key to see its window come and go. */
export function Questions() {
  const theme = useTheme()
  return Object.entries(examples(theme)).map(([title, asked]) => (
    <Shown key={title} title={title}>
      <View style={{ gap: 16 }}>
        <AskCard asked={asked} />
        <Button kind="quiet" label="Voir" onPress={() => ask(asked)} />
      </View>
    </Shown>
  ))
}
