import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { CaseSensitive, Regex } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { ScrollView } from 'react-native'
import { plural } from '@capi/shared/plural'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import {
  addRule,
  offerRule,
  removeRule,
  suggestedRuleQuery,
  useRuleOffer,
} from '#/operations/rule-offer'
import type { RuleOffer } from '#/operations/rule-offer'
import { Card } from '#/ui/Card'
import { SaveDock } from '#/ui/KeyboardDock'
import { TextRow, ValueRow } from '#/ui/SettingRow'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

const moved = (updated: number) =>
  updated === 0
    ? 'Aucune opération n’a changé'
    : plural(updated, 'opération reclassée', 'opérations reclassées')

/**
 * « Créer une règle » after a correction (#1264), a half panel: the word
 * the API proposes, to change, and the category just chosen. Saved, the
 * rule is applied at once, with « Annuler ». Its other settings (account,
 * amounts, order) are on the Règles page.
 */
export default function Rule() {
  // As it opens: saving drops the offer, and the panel closes by itself.
  const [offer] = useState(useRuleOffer())
  // Opened by its address with nothing to offer: nothing to show.
  useEffect(() => {
    if (!offer) router.back()
  }, [offer])
  return <Sheet>{offer && <Form offer={offer} />}</Sheet>
}

function Form({ offer }: { offer: RuleOffer }) {
  const theme = useTheme()
  const suggestion = useQuery(suggestedRuleQuery(offer))
  const [typed, setTyped] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pattern = typed ?? suggestion.data?.labelPattern ?? ''
  const regex = suggestion.data?.matchType === 'regex'

  async function save() {
    if (!suggestion.data || busy) return
    setBusy(true)
    setError(null)
    try {
      const { rule, updated } = await addRule({
        ...suggestion.data,
        labelPattern: pattern.trim(),
      })
      haptic.done()
      offerRule(null)
      router.back()
      toast({
        text: `Règle ajoutée · ${moved(updated)}`,
        action: {
          label: 'Annuler',
          run: () => {
            haptic.key()
            removeRule(rule.id)
              .then(() => toast({ text: 'Règle retirée' }))
              .catch((failure: unknown) =>
                toast({ text: saveFailure(failure) }),
              )
          },
        },
      })
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
      setBusy(false)
    }
  }

  return (
    <>
      <ScrollView
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          padding: 18,
          paddingTop: 30,
          paddingBottom: 170,
          gap: 16,
        }}
      >
        <T size={20} weight={600} accessibilityRole="header">
          Nouvelle règle
        </T>
        <T size={16.5} color={theme.muted}>
          {regex
            ? 'Les opérations dont le libellé suit ce motif seront classées dans cette catégorie, celles déjà là aussi.'
            : 'Les opérations dont le libellé contient ces mots seront classées dans cette catégorie, celles déjà là aussi.'}
        </T>
        <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
          <TextRow
            icon={regex ? Regex : CaseSensitive}
            color={theme.chart1}
            label={regex ? 'Motif' : 'Le libellé contient'}
            value={pattern}
            maxLength={200}
            onChange={setTyped}
          />
          <ValueRow
            icon={categoryIcon(offer.category.icon)}
            color={offer.category.color ?? theme.muted}
            label="Catégorie"
            value={offer.category.name}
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
      <SaveDock
        label="Créer la règle"
        busy={busy}
        disabled={!suggestion.data || pattern.trim() === ''}
        onSave={() => void save()}
      />
    </>
  )
}
