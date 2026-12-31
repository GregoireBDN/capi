import { DEFAULT_TERM, everyWords } from '@capi/shared/subscription-follow'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { BadgeCheck, Check, SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { Keyboard, ScrollView, View } from 'react-native'
import { currentDay } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import {
  describeSchedule,
  formatChargeCount,
  formatDayMonth,
  formatRelativeDay,
  SECTION_LABELS,
} from '@capi/shared/recurring'
import {
  draftBody,
  draftErrors,
  draftOf,
  previewItem,
} from '@capi/shared/recurring-draft'
import type { RecurringDraft } from '@capi/shared/recurring-draft'
import { savedMessage } from '@capi/shared/recurring-page'
import { ALL_MONTHS } from '@capi/shared/transaction-search'
import { SECTION_TONES } from '@capi/shared/tones'
import type {
  CategoryDto,
  RecurringItemDto,
  UpdateRecurringItemDto,
} from '#/api/types.gen'
import { PanelNote } from '#/envelopes/PanelNote'
import { haptic } from '#/lib/haptics'
import { categoriesQuery } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { ROOM } from '#/operations/DetailPage'
import { amountText } from '#/subscriptions/ItemRows'
import { DecisionPage } from '#/subscriptions/panel/DecisionPage'
import { EndPage } from '#/subscriptions/panel/EndPage'
import { Hero } from '#/subscriptions/panel/Hero'
import {
  EndedLine,
  History,
  Keys,
  Settings,
} from '#/subscriptions/panel/Overview'
import type { Detail } from '#/subscriptions/panel/Overview'
import {
  AmountPage,
  CategoryPage,
  RhythmPage,
  SectionPage,
} from '#/subscriptions/panel/Pages'
import { IconPage } from '#/subscriptions/panel/IconPage'
import { SharePage } from '#/subscriptions/panel/SharePage'
import { useItemShare } from '#/subscriptions/panel/use-share'
import { itemsQuery, fileProof, updateItem } from '#/subscriptions/queries'
import { SECTIONS } from '#/subscriptions/sections'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { KeyboardDock, SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import { PanelTop } from '#/ui/PanelTop'

/**
 * One recurring item, a half panel: opened by its row on its editor
 * (#1253), or by a row of « À traiter » on its decision (`on=decision`),
 * whose « Tout voir » turns to the editor; from someone's usual share, on
 * « Partager » (`on=share`, #1879).
 */
export default function Subscription() {
  const { id, on } = useLocalSearchParams<{ id: string; on?: string }>()
  const list = useQuery(itemsQuery)
  const item = list.data?.find((own) => own.id === id)
  if (item) return <Editor key={item.id} item={item} opened={on} />
  return (
    <Sheet>
      {list.isError ? (
        <LoadError
          error={list.error}
          busy={list.isFetching}
          onRetry={() => void list.refetch()}
        />
      ) : (
        list.data && (
          <View style={{ padding: 18, paddingTop: 40 }}>
            <EmptyState icon={SearchX} title="Abonnement introuvable" />
          </View>
        )
      )}
    </Sheet>
  )
}

/** What is being sent, so the right key turns. */
type Sending =
  | 'save'
  | 'confirm'
  | 'status'
  | 'end'
  | 'keep'
  | 'share'
  | 'unshare'
  | null

function Editor({
  item,
  opened,
}: {
  item: RecurringItemDto
  /** On its `decision`, or on who shares it (`share`). */
  opened: string | undefined
}) {
  const sharing = opened === 'share'
  const theme = useTheme()
  const today = currentDay()
  const categories = useQuery(categoriesQuery).data ?? []
  const [draft, setDraft] = useState(() => draftOf(item))
  // Once « Tout voir » is tapped the decision is left behind for good.
  const [decision, setDecision] = useState(opened === 'decision')
  const [detail, setDetail] = useState<Detail>(sharing ? 'share' : 'category')
  const [step, setStep] = useState(sharing ? 1 : 0)
  const [sending, setSending] = useState<Sending>(null)
  const [error, setError] = useState<string | null>(null)
  const busy = sending !== null
  const errors = draftErrors(draft)
  const invalid = errors.name !== null || errors.amount !== null
  const changed =
    JSON.stringify(draft) !== JSON.stringify(draftOf(item)) && !decision
  const share = useItemShare(item)
  const letGo = useUnsaved((changed || share.ready) && !busy)
  const debit = item.direction === 'debit'
  const color =
    theme[debit ? SECTION_TONES[draft.section] : SECTIONS.incomes.tone]
  const change = (patch: Partial<RecurringDraft>) =>
    setDraft((current) => ({ ...current, ...patch }))

  /** One request, then the panel closes on what it did, with its undo. */
  async function act(
    kind: Exclude<Sending, null>,
    run: () => Promise<{
      text: string
      tone?: 'failed'
      undo?: () => Promise<unknown>
    }>,
  ) {
    if (busy) return
    setSending(kind)
    setError(null)
    try {
      const { text, tone, undo } = await run()
      haptic.done()
      letGo()
      router.back()
      toast({
        text,
        tone,
        ...(undo && {
          action: {
            label: 'Annuler',
            run: () => {
              haptic.key()
              undo().catch((failure: unknown) =>
                toastFailed(saveFailure(failure)),
              )
            },
          },
        }),
      })
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
      setSending(null)
    }
  }
  /** A change of the item itself, undone by another. */
  const send = (
    kind: Exclude<Sending, null>,
    body: UpdateRecurringItemDto,
    done: (saved: RecurringItemDto) => {
      text: string
      undo?: UpdateRecurringItemDto
    },
  ) =>
    act(kind, async () => {
      const { text, undo } = done(await updateItem(item.id, body))
      return { text, undo: undo && (() => updateItem(item.id, undo)) }
    })
  const status = (
    kind: Exclude<Sending, null>,
    next: 'confirmed' | 'dismissed' | 'suggested',
    body: UpdateRecurringItemDto = {},
  ) =>
    void send(kind, { ...body, status: next }, (saved) => ({
      text: savedMessage(saved, next),
    }))
  const open = (page: Detail) => {
    Keyboard.dismiss()
    setDetail(page)
    setStep(1)
  }
  const back = () => setStep(0)
  const page = { item, draft, onChange: change, onBack: back }
  const pages: Record<Detail, React.ReactNode> = {
    amount: <AmountPage {...page} error={errors.amount} />,
    category: <CategoryPage {...page} categories={categories} />,
    section: <SectionPage {...page} />,
    rhythm: <RhythmPage {...page} />,
    end: (
      <EndPage
        item={item}
        today={today}
        busy={sending === 'end'}
        onBack={back}
        onSave={(end, proof) =>
          void act('end', async () => {
            const saved = await updateItem(item.id, end)
            const ended = `Résilié au ${formatDayMonth(end.endedOn, today)} · ${saved.name}`
            // Its own request: the cancellation stands even if the file fails.
            const kept = await fileProof(saved, proof)
            return {
              text: kept ? ended : `Résilié, mais sans la preuve`,
              tone: kept ? undefined : 'failed',
              undo: () =>
                updateItem(item.id, {
                  endedOn: item.endedOn,
                  notes: item.notes,
                }),
            }
          })
        }
      />
    ),
    icon: (
      <IconPage
        name={draft.name.trim() || item.name}
        icon={draft.icon}
        color={color}
        category={categories.find(({ id }) => id === draft.categoryId)}
        onBack={back}
        onPick={(icon) => change({ icon })}
      />
    ),
    share: (
      <SharePage
        item={item}
        share={share}
        onBack={() => {
          share.reset()
          back()
        }}
      />
    ),
  }

  if (decision)
    return (
      <Sheet>
        <PanelPages step={step} onStep={setStep} locked>
          <Decision
            item={item}
            today={today}
            error={error}
            sending={sending}
            onKeep={() =>
              void send('keep', { keepRenewal: true }, (saved) => ({
                text: `Abonnement gardé · ${saved.name}`,
                undo: { keepRenewal: false },
              }))
            }
            onEnd={() => {
              haptic.open()
              open('end')
            }}
            onStatus={status}
            onMore={() => setDecision(false)}
          />
          {pages[detail]}
        </PanelPages>
      </Sheet>
    )

  const body = draftBody(item, draft)
  return (
    <Sheet>
      <PanelPages step={step} onStep={setStep} locked>
        <Overview
          item={item}
          draft={draft}
          categories={categories}
          color={color}
          today={today}
          error={error}
          busy={busy}
          sending={sending}
          changed={changed}
          onChange={change}
          onOpen={open}
          onStatus={(next) => status('status', next)}
          onReactivate={() =>
            void send('status', { endedOn: null }, (saved) => ({
              text: `Réactivé · ${saved.name}`,
              undo: { endedOn: item.endedOn },
            }))
          }
        />
        {pages[detail]}
      </PanelPages>
      {step === 0 && (
        <KeyboardDock>
          <Button
            icon={Check}
            label="Enregistrer"
            busy={sending === 'save'}
            disabled={invalid || busy || !changed}
            onPress={() =>
              void send('save', body, (saved) => ({
                text: savedMessage(saved),
              }))
            }
          />
          {item.status === 'suggested' && (
            <Button
              kind="quiet"
              icon={BadgeCheck}
              label="Confirmer"
              busy={sending === 'confirm'}
              disabled={invalid || busy}
              onPress={() => status('confirm', 'confirmed', body)}
            />
          )}
        </KeyboardDock>
      )}
      {step === 1 && detail === 'share' && (
        <SaveDock
          busy={sending === 'share'}
          disabled={!share.ready || busy}
          onSave={() => void act('share', share.save)}
          deleteLabel="Ne plus partager"
          onDelete={share.stop && (() => void act('unshare', share.stop!))}
          above={<PanelNote>{error}</PanelNote>}
        />
      )}
    </Sheet>
  )
}

/**
 * What waits for a yes or a no: a prepaid term that ends (keep it or cancel
 * it), or a series Capi found (confirm it or ignore it).
 */
function Decision({
  item,
  today,
  error,
  sending,
  onKeep,
  onEnd,
  onStatus,
  onMore,
}: {
  item: RecurringItemDto
  today: string
  error: string | null
  sending: Sending
  onKeep: () => void
  onEnd: () => void
  onStatus: (
    kind: 'confirm' | 'status',
    next: 'confirmed' | 'dismissed',
  ) => void
  onMore: () => void
}) {
  const theme = useTheme()
  if (item.renewalReminder && item.renewalDate !== null)
    return (
      <DecisionPage
        item={item}
        today={today}
        color={theme[SECTIONS.renew.tone]}
        amount={formatCents(item.typicalAmountCents)}
        facts={[
          `Payé ${everyWords(item.termMonths ?? DEFAULT_TERM)}`,
          `Fin le ${formatDayMonth(item.renewalDate, today)}, ${formatRelativeDay(item.renewalDate, today)}`,
          item.accountName,
          error,
        ]}
        explain="Garder : il repart pour la même durée. Résilier : il s’arrête à la fin."
        confirm={{ label: 'Garder', busy: sending === 'keep', onPress: onKeep }}
        refuse={{ label: 'Résilier', danger: true, onPress: onEnd }}
        onMore={onMore}
      />
    )
  return (
    <DecisionPage
      item={item}
      today={today}
      color={theme[SECTIONS.news.tone]}
      amount={amountText(item)}
      facts={[
        describeSchedule(item),
        formatChargeCount(item, today),
        item.accountName,
        error,
      ]}
      explain="Capi l’a vu revenir. Confirmer : il compte chaque mois. Ignorer : il ne sera plus proposé."
      confirm={{
        label: 'Confirmer',
        busy: sending === 'confirm',
        onPress: () => onStatus('confirm', 'confirmed'),
      }}
      refuse={{
        label: 'Ignorer',
        busy: sending === 'status',
        onPress: () => onStatus('status', 'dismissed'),
      }}
      onMore={onMore}
    />
  )
}

/** The editor's first page (#1253): the card, the keys, the settings, the charges. */
function Overview({
  item,
  draft,
  categories,
  color,
  today,
  error,
  busy,
  sending,
  changed,
  onChange,
  onOpen,
  onStatus,
  onReactivate,
}: {
  item: RecurringItemDto
  draft: RecurringDraft
  categories: readonly CategoryDto[]
  color: string
  today: string
  error: string | null
  busy: boolean
  sending: Sending
  changed: boolean
  onChange: (patch: Partial<RecurringDraft>) => void
  onOpen: (page: Detail) => void
  onStatus: (status: 'dismissed' | 'suggested') => void
  onReactivate: () => void
}) {
  const theme = useTheme()
  const errors = draftErrors(draft)
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        ...ROOM,
        paddingBottom: item.status === 'suggested' ? 190 : 130,
      }}
    >
      <PanelTop
        title={
          item.direction === 'debit' ? SECTION_LABELS[draft.section] : 'Revenu'
        }
      />
      <Hero
        item={{ ...previewItem(item, draft), icon: draft.icon }}
        name={draft.name.trim() || item.name}
        color={color}
        today={today}
        onAmount={draft.termMonths === null ? () => onOpen('amount') : null}
        onIcon={() => onOpen('icon')}
      />
      <EndedLine
        item={item}
        today={today}
        busy={busy}
        onDate={() => onOpen('end')}
        onReactivate={onReactivate}
      />
      <Keys
        item={item}
        busy={busy}
        dismissing={sending === 'status'}
        // In the editor's place: never a panel on a panel.
        onPlan={
          changed
            ? null
            : () =>
                router.replace({ pathname: '/offre', params: { id: item.id } })
        }
        onShare={() => onOpen('share')}
        onEnd={() => onOpen('end')}
        onStatus={onStatus}
      />
      <Settings
        item={item}
        draft={draft}
        category={categories.find(({ id }) => id === draft.categoryId)}
        onChange={onChange}
        onOpen={onOpen}
      />
      {(errors.name ?? errors.amount ?? error) && (
        <T size={16} color={theme.destructive}>
          {errors.name ?? errors.amount ?? error}
        </T>
      )}
      <History
        item={item}
        today={today}
        color={color}
        onAll={() => {
          haptic.open()
          router.back()
          // Typed and not saved: the panel asks first, and stays.
          if (changed) return
          router.push({
            pathname: '/transactions',
            params: {
              month: ALL_MONTHS,
              q: item.searchText,
              account: item.accountId,
            },
          })
        }}
      />
    </ScrollView>
  )
}
