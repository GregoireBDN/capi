import {
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BadgeCheckIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import type { RecurringItemDto, UpdateRecurringItemDto } from '#/api/types.gen'
import { CategoryPickerSheet } from '#/components/categories'
import { RecurringShareSectionIfOn } from '#/components/owed'
import {
  EDITOR_STEADY_HEIGHT,
  editorSide,
  FORM_SHEET_FORM,
  FormSheetBody,
  FormSheetSave,
} from '#/components/sheets'
import { useProofId } from './CancellationProof'
import { EndedLine } from './EndedLine'
import { formatChargedAfterEnd, formatEnd } from '@capi/shared/recurring'
import { IconSheet } from './IconSheet'
import {
  afterRecurringChanged,
  confirmedMessage,
  recurringErrorMessage,
  undoableRecurringToast,
  updateRecurringItem,
} from './queries'
import { draftBody, previewItem } from '@capi/shared/recurring-draft'
import { useRecurringDraft } from './use-recurring-draft'
import type { RecurringEditorProps } from './recurring-editor-props'
import { RecurringHero } from './RecurringHero'
import { RecurringHistory } from './RecurringHistory'
import { RecurringKeys } from './RecurringKeys'
import { AmountScreen, RhythmScreen } from './RecurringScreens'
import { RecurringSettings } from './RecurringSettings'
import { SECTION_LABELS } from '@capi/shared/recurring'
import { SECTION_COLORS, SectionChoice } from './SectionChoice'
import { SECTIONS } from './sections'
import { usualCategoryIds } from './usual-categories'

/** The editor's own screens, over its overview; ‹ goes back. */
type Screen = 'overview' | 'amount' | 'section' | 'rhythm' | 'share'

const SCREEN_TITLES: Record<Exclude<Screen, 'overview'>, string> = {
  amount: 'Montant',
  section: 'Rangé dans',
  rhythm: 'Rythme',
  share: 'Partager',
}

/** The toast of a saved item, by what was asked. */
function savedMessage(saved: RecurringItemDto, body: UpdateRecurringItemDto) {
  if (body.status === 'confirmed') return confirmedMessage(saved)
  if (body.status === 'dismissed') return `${saved.name} ignoré`
  if (body.status === 'suggested') {
    return `${saved.name} remis dans les suggestions`
  }
  return `${saved.name} enregistré`
}

/** Saves the item, or reactivates a cancelled one; both close the editor. */
function useRecurringSaves(item: RecurringItemDto, onDone: () => void) {
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (body: UpdateRecurringItemDto) =>
      updateRecurringItem(item.id, body),
    onSuccess: async (saved, body) => {
      toast.success(savedMessage(saved, body))
      onDone()
      await afterRecurringChanged(queryClient)
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })
  const reactivate = useMutation({
    mutationFn: () => updateRecurringItem(item.id, { endedOn: null }),
    onSuccess: (saved) => {
      onDone()
      undoableRecurringToast(queryClient, `${saved.name} réactivé`, saved.id, {
        endedOn: item.endedOn,
      })
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })
  return { save, reactivate, pending: save.isPending || reactivate.isPending }
}

/** « Résilié · fin le … » with its keys, once the item has an end. */
function EndOfItem({
  item,
  today,
  saves,
  onEnd,
}: {
  item: RecurringItemDto
  today: string
  saves: ReturnType<typeof useRecurringSaves>
  onEnd: (item: RecurringItemDto) => void
}) {
  const [proofId, setProofId] = useProofId(item)
  const end = formatEnd(item, today)
  if (!end || item.status !== 'confirmed') return null
  return (
    <EndedLine
      item={item}
      end={end}
      chargedAfterEnd={formatChargedAfterEnd(item, today)}
      today={today}
      pending={saves.pending}
      reactivating={saves.reactivate.isPending}
      proofId={proofId}
      onProofChange={setProofId}
      onEnd={onEnd}
      onReactivate={() => saves.reactivate.mutate()}
    />
  )
}

type ContentProps = Omit<RecurringEditorProps, 'item'> & {
  item: RecurringItemDto
}

/** The draft of one item, its screens and what saves them. */
function useEditor({ item, onOpenChange }: ContentProps) {
  const id = useId()
  const [screen, setScreen] = useState<Screen>('overview')
  /** The panels opened over the editor. */
  const [picking, setPicking] = useState<'icon' | 'category' | null>(null)
  const form = useRecurringDraft(item)
  const saves = useRecurringSaves(item, () => onOpenChange(false))
  const invalid = form.errors.name !== null || form.errors.amount !== null
  const color =
    item.direction === 'debit'
      ? SECTION_COLORS[form.draft.section]
      : SECTIONS.incomes.color
  return {
    id,
    screen,
    setScreen,
    picking,
    setPicking,
    ...form,
    saves,
    invalid,
    color,
  }
}

type Editor = ReturnType<typeof useEditor>

/** The first screen: the card, its keys, the settings, the history. */
function Overview({ editor, ...props }: ContentProps & { editor: Editor }) {
  const { item, today, categories } = props
  const { draft, saves } = editor
  const status = saves.save.isPending ? saves.save.variables.status : undefined
  return (
    <>
      <RecurringHero
        item={previewItem(item, draft)}
        name={draft.name.trim() || item.name}
        icon={draft.icon}
        color={editor.color}
        today={today}
        invalid={editor.errors.amount !== null}
        onIcon={() => editor.setPicking('icon')}
        onAmount={
          draft.termMonths === null ? () => editor.setScreen('amount') : null
        }
      />
      <EndOfItem item={item} today={today} saves={saves} onEnd={props.onEnd} />
      <RecurringKeys
        item={item}
        disabled={saves.pending}
        dismissing={status === 'dismissed' || status === 'suggested'}
        onChangePlan={props.onChangePlan}
        onShare={() => editor.setScreen('share')}
        onEnd={props.onEnd}
        onDismiss={() => saves.save.mutate({ status: 'dismissed' })}
        onRestore={() => saves.save.mutate({ status: 'suggested' })}
      />
      <RecurringSettings
        id={editor.id}
        item={item}
        draft={draft}
        category={categories.find((c) => c.id === draft.categoryId)}
        nameError={editor.errors.name}
        onChange={editor.change}
        onOpen={(target) =>
          target === 'category'
            ? editor.setPicking('category')
            : editor.setScreen(target)
        }
      />
      <RecurringHistory item={item} today={today} color={editor.color} />
    </>
  )
}

function ScreenBody({ editor, ...props }: ContentProps & { editor: Editor }) {
  const { item } = props
  const { id, draft, change, screen, setScreen } = editor
  switch (screen) {
    case 'overview':
      return <Overview {...props} editor={editor} />
    case 'amount':
      return (
        <AmountScreen
          id={id}
          item={item}
          draft={draft}
          error={editor.errors.amount}
          onChange={change}
        />
      )
    case 'rhythm':
      return (
        <RhythmScreen id={id} item={item} draft={draft} onChange={change} />
      )
    case 'section':
      return (
        <SectionChoice
          value={draft.section}
          onPick={(section) => {
            change({ section })
            setScreen('overview')
          }}
        />
      )
    case 'share':
      return (
        <RecurringShareSectionIfOn
          item={item}
          onDone={() => setScreen('overview')}
        />
      )
  }
}

/** The panels over the editor: its mark (#1217) and its category. */
function Pickers({ editor, ...props }: ContentProps & { editor: Editor }) {
  const { item, categories } = props
  const { draft, change, picking, setPicking } = editor
  const debit = item.direction === 'debit'
  return (
    <>
      <IconSheet
        open={picking === 'icon'}
        onOpenChange={(open) => setPicking(open ? 'icon' : null)}
        name={draft.name.trim() || item.name}
        value={draft.icon}
        color={editor.color}
        categoryIcon={item.categoryIcon}
        onChange={(icon) => change({ icon })}
      />
      <CategoryPickerSheet
        open={picking === 'category'}
        onOpenChange={(open) => setPicking(open ? 'category' : null)}
        title="Catégorie"
        categories={categories}
        kinds={[debit ? 'expense' : 'income']}
        preferred={usualCategoryIds(categories, item.direction)}
        value={draft.categoryId || null}
        onPick={(categoryId) => {
          const slug = categories.find((c) => c.id === categoryId)?.slug
          change({
            categoryId,
            // Filed under Abonnements: shown there too (#767).
            ...(debit &&
              slug === 'subscriptions' && { section: 'subscription' }),
          })
        }}
        none={{
          label: 'Sans catégorie',
          selected: draft.categoryId === '',
          onPick: () => change({ categoryId: '' }),
        }}
      />
    </>
  )
}

function EditorContent(props: ContentProps) {
  const { item } = props
  const editor = useEditor(props)
  const { screen, setScreen, draft, saves, invalid } = editor
  const onOverview = screen === 'overview'
  const title =
    item.direction === 'debit' ? SECTION_LABELS[draft.section] : 'Revenu'

  function submit(event: React.FormEvent) {
    event.preventDefault()
    // A share is saved by its own key, on its screen.
    if (invalid || screen === 'share') return
    saves.save.mutate(draftBody(item, draft))
  }

  return (
    <>
      <form noValidate onSubmit={submit} className={FORM_SHEET_FORM}>
        <SheetBar
          title={onOverview ? title : SCREEN_TITLES[screen]}
          onBack={onOverview ? undefined : () => setScreen('overview')}
          backLabel={`Retour à ${item.name}`}
        />
        <SheetDescription className="sr-only">
          {draft.name.trim() || item.name}
        </SheetDescription>
        {/* Each screen opens at its top. */}
        <FormSheetBody key={screen} className="space-y-5 pt-1 pb-6">
          <ScreenBody {...props} editor={editor} />
        </FormSheetBody>
        {screen !== 'share' && (
          <FormSheetSave
            disabled={invalid || saves.pending}
            loading={saves.save.isPending}
            second={
              item.status === 'suggested'
                ? {
                    icon: BadgeCheckIcon,
                    label: 'Confirmer',
                    name: 'Enregistrer et confirmer',
                    variant: 'success',
                    disabled: invalid || saves.pending,
                    onClick: () =>
                      saves.save.mutate({
                        ...draftBody(item, draft),
                        status: 'confirmed',
                      }),
                  }
                : undefined
            }
          />
        )}
      </form>
      <Pickers {...props} editor={editor} />
    </>
  )
}

/**
 * Edits a recurring item (#1253, the owner's « B · Carte couleur »): its
 * card in its section's colour (mark, name, amount), round keys for what
 * can be done with it, one card of settings, its history, and one
 * « Enregistrer ». From the bottom on a phone, a modal otherwise.
 */
export function RecurringEditor({ item, ...props }: RecurringEditorProps) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={item !== null} onOpenChange={props.onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        onOpenAutoFocus={(event) => {
          // Opening focuses the panel, never a field (nor the keyboard).
          event.preventDefault()
          ;(event.currentTarget as HTMLElement | null)?.focus()
        }}
        className={`gap-0 ${EDITOR_STEADY_HEIGHT}`}
      >
        {/* A fresh draft for each item opened. */}
        {item && <EditorContent key={item.id} item={item} {...props} />}
      </SheetContent>
    </Sheet>
  )
}
