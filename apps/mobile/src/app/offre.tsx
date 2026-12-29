import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { Keyboard, ScrollView } from 'react-native'
import { currentDay } from '@capi/shared/calendar'
import {
  isIncomplete,
  newSubscription,
  planBody,
} from '@capi/shared/new-subscription'
import type { NewSubscription } from '@capi/shared/new-subscription'
import { formatDayMonth } from '@capi/shared/recurring'
import type { RecurringItemDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { ROOM } from '#/operations/DetailPage'
import { failureText, useChoices } from '#/subscriptions/plan/choices'
import type { Page } from '#/subscriptions/plan/choices'
import { PlanForm } from '#/subscriptions/plan/Form'
import { PlanPage } from '#/subscriptions/plan/Pages'
import { changePlan, createItem, itemsQuery } from '#/subscriptions/queries'
import { Button } from '#/ui/Button'
import { KeyboardDock } from '#/ui/KeyboardDock'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { toast } from '#/ui/Toast'

/**
 * « Nouvel abonnement » (#914, #1263), a half panel: a subscription added
 * by hand before its first charge, its name, its price, its rhythm, the
 * day it starts, its account and its category. With `id`, the same panel
 * is « Changer d'offre »: a new price and rhythm from a day. One paid
 * upfront is declared from its payment, in the operation's panel.
 */
export default function PlanRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const list = useQuery({ ...itemsQuery, enabled: Boolean(id) })
  const item = list.data?.find((own) => own.id === id)
  if (id && !item) return <Sheet>{null}</Sheet>
  return <Plan key={id ?? 'new'} item={item ?? null} />
}

function Plan({ item }: { item: RecurringItemDto | null }) {
  const today = currentDay()
  const changing = item !== null
  const [draft, setDraft] = useState(() => newSubscription(item, today))
  const [page, setPage] = useState<Page>('rhythm')
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const choices = useChoices(draft, !changing)
  const letGo = useUnsaved(
    JSON.stringify(draft) !== JSON.stringify(newSubscription(item, today)) &&
      !busy,
  )
  const change = (patch: Partial<NewSubscription>) =>
    setDraft((current) => ({ ...current, ...patch }))
  const open = (next: Page) => {
    Keyboard.dismiss()
    setPage(next)
    setStep(1)
  }
  const missing = isIncomplete(draft) || (!changing && !choices.account)

  async function save() {
    if (busy || missing) return
    setBusy(true)
    setError(null)
    try {
      const name = draft.name.trim()
      const saved = item
        ? await changePlan(item.id, {
            ...planBody(draft),
            ...(name !== item.name ? { name } : {}),
          })
        : await createItem({
            ...planBody(draft),
            name,
            accountId: choices.account?.id ?? '',
            categoryId: choices.category?.id ?? null,
          })
      haptic.done()
      letGo()
      router.back()
      toast({
        text: item
          ? `Nouvelle offre le ${formatDayMonth(draft.startsOn, today)} · ${saved.name}`
          : `Abonnement ajouté · ${saved.name}`,
      })
    } catch (failure) {
      haptic.refused()
      setError(failureText(failure, changing))
      setBusy(false)
    }
  }

  return (
    <Sheet>
      <PanelPages step={step} onStep={setStep} locked>
        <ScrollView
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{ ...ROOM, paddingBottom: 130 }}
        >
          <PlanForm
            draft={draft}
            item={item}
            choices={choices}
            today={today}
            error={error}
            onChange={change}
            onOpen={open}
          />
        </ScrollView>
        <PlanPage
          page={page}
          draft={draft}
          choices={choices}
          changing={changing}
          today={today}
          onChange={change}
          onPick={(patch) => {
            change(patch)
            setStep(0)
          }}
          onBack={() => setStep(0)}
        />
      </PanelPages>
      {step === 0 && (
        <KeyboardDock>
          <Button
            icon={Check}
            label={changing ? 'Changer d’offre' : 'Ajouter'}
            busy={busy}
            disabled={missing || busy}
            onPress={() => void save()}
          />
        </KeyboardDock>
      )}
    </Sheet>
  )
}
