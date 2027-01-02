import { shortName } from '@capi/shared/positions'
import { QUESTIONS } from '@capi/shared/questions'
import {
  handTitle,
  handTitleErrors,
  handTitleStart,
  titleBody,
  titleCode,
  titleCodes,
  titleDraft,
  titleFigures,
} from '@capi/shared/titles'
import type { Title, TitleDraft } from '@capi/shared/titles'
import { Button, ConfirmDialog } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Trash2Icon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import {
  FORM_SHEET_FORM,
  FORM_SHEET_KEY,
  FormSheetBody,
  FormSheetFooter,
  HalfFormSheet,
  SheetScroll,
} from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'
import {
  ByHandKey,
  FoundHoldings,
  HoldingCard,
  HoldingsSearchField,
} from '#/components/steps'
import type { HoldingsSearch } from '#/components/steps'
import { toast } from '#/lib/toast'
import {
  afterPositionsChanged,
  positionsQuery,
  removeLine,
  upsertLine,
} from './queries'
import { titleBadge } from './TitleBadge'
import { HandTitleFields, TitleRows } from './TitleFields'
import { useSecuritySearch } from './use-security-search'

/** Keeps the title or takes it off (sold), says it, and closes. */
function useTitleWrites({
  accountId,
  held,
  draft,
  onDone,
}: {
  accountId: string
  /** It is in the account already. */
  held: boolean
  draft: TitleDraft | undefined
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const name = draft ? shortName(draft.title.name) : ''
  const save = useMutation({
    mutationFn: (kept: TitleDraft) =>
      upsertLine(accountId, kept.title.isin, titleBody(kept)),
    onSuccess: async () => {
      toast.success(`Titre ${held ? 'mis à jour' : 'ajouté'} · ${name}`)
      onDone()
      await afterPositionsChanged(queryClient)
    },
  })
  const remove = useMutation({
    mutationFn: (isin: string) => removeLine(accountId, isin),
    onSuccess: async () => {
      toast.success(`Titre retiré · ${name}`)
      onDone()
      await afterPositionsChanged(queryClient)
    },
    onError: () => toast.error('Titre pas retiré, réessaie'),
  })
  return { save, remove }
}

const ADD = 'Ajouter un titre'

/**
 * The first page of a new one: its name searched, or found down the list;
 * the field and « Ajouter à la main » stay while it scrolls.
 */
function SearchPage({
  search,
  onByHand,
}: {
  search: HoldingsSearch
  onByHand: () => void
}) {
  const list = useRef<HTMLDivElement>(null)
  // Other words, another list: read from its top.
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0
  }, [search.typed])
  return (
    <>
      <div className="shrink-0 px-4 pt-1 pb-3">
        <HoldingsSearchField search={search} />
      </div>
      <SheetScroll ref={list} className="px-4 pt-0 pb-3">
        <FoundHoldings search={search} />
      </SheetScroll>
      <FormSheetFooter>
        <ByHandKey className={FORM_SHEET_KEY} onSelect={onByHand} />
      </FormSheetFooter>
    </>
  )
}

/**
 * Adds a title to a PEA or a compte-titres, or corrects one, as of today
 * (ADR 0006: today's statement, or a copy of the latest one dated today), or
 * takes it off (sold). The first steps' « Un par un » in a half panel
 * (#1955): a name searched, then one big figure, how many. A title already
 * there opens on its figure.
 */
export function LineEditor({
  open,
  onOpenChange,
  accountId,
  addLabel,
  line,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId: string
  /** « Ajouter au PEA », on a new one. */
  addLabel?: string
  /** The title to correct, or undefined to add one. */
  line?: PositionLineDto
}) {
  const positions = useQuery({ ...positionsQuery(accountId), enabled: open })
  const [byHand, setByHand] = useState(false)
  const [draft, setDraft] = useState(() => line && titleDraft(line, line))
  const [confirmOpen, setConfirmOpen] = useState(false)
  const lineOf = (isin?: string) =>
    positions.data?.lines.find((one) => one.isin === isin)
  const pick = (title: Title) => {
    save.reset()
    setDraft(titleDraft(title, lineOf(title.isin)))
  }
  const { search, typed, clear } = useSecuritySearch({
    enabled: open && !line,
    onPick: pick,
  })
  // A fresh form on every opening, before the panel is drawn.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      clear()
      setByHand(false)
      setDraft(line && titleDraft(line, line))
    }
  }
  const held = line !== undefined || lineOf(draft?.title.isin) !== undefined
  const close = () => {
    setConfirmOpen(false)
    onOpenChange(false)
  }
  const { save, remove } = useTitleWrites({
    accountId,
    held,
    draft,
    onDone: close,
  })

  const words = held
    ? { title: 'Modifier le titre' }
    : { title: ADD, saveLabel: addLabel }
  const searchPage: HalfSheetPage = {
    title: ADD,
    tall: true,
    content: <SearchPage search={search} onByHand={() => setByHand(true)} />,
  }
  const byHandPage: HalfSheetPage = {
    title: 'Son nom et son code',
    onBack: () => setByHand(false),
    content: <HandTitlePage start={typed} onNext={pick} />,
  }

  return (
    <>
      <HalfFormSheet
        open={open}
        onClose={close}
        {...words}
        card
        description="Ce que le compte contient à partir d’aujourd’hui."
        onBack={line ? undefined : () => setDraft(undefined)}
        loading={save.isPending}
        disabled={!draft || !titleFigures(draft).ready}
        page={draft ? undefined : byHand ? byHandPage : searchPage}
        second={
          held
            ? {
                icon: Trash2Icon,
                label: 'Retirer',
                name: 'Retirer ce titre',
                variant: 'danger',
                onClick: () => setConfirmOpen(true),
              }
            : undefined
        }
        onSubmit={() => draft && save.mutate(draft)}
      >
        {draft && (
          <TitleAmount
            draft={draft}
            held={held}
            failed={save.isError}
            onChange={setDraft}
          />
        )}
      </HalfFormSheet>
      {draft && held && (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          question={QUESTIONS.line(shortName(draft.title.name))}
          loading={remove.isPending}
          onConfirm={() => remove.mutate(draft.title.isin)}
        />
      )}
    </>
  )
}

/** How many of it, the price of one, what was paid, and all of them. */
function TitleAmount({
  draft,
  held,
  failed,
  onChange,
}: {
  draft: TitleDraft
  /** Corrected: its ISIN is said, and no field takes the cursor. */
  held: boolean
  /** The save did not go through. */
  failed: boolean
  onChange: (draft: TitleDraft) => void
}) {
  const { totalCents, gain } = titleFigures(draft)
  return (
    <HoldingCard
      badge={titleBadge(draft.title)}
      name={shortName(draft.title.name)}
      detail={held ? titleCodes(draft.title) : titleCode(draft.title)}
      worthCents={totalCents}
      gain={gain}
      value={draft.quantity}
      onChange={(quantity) => onChange({ ...draft, quantity })}
      autoFocus={!held}
      failure={failed ? 'Pas enregistré, réessaie' : null}
    >
      <TitleRows draft={draft} onChange={onChange} withPaid />
    </HoldingCard>
  )
}

/** One that no list knows. */
function HandTitlePage({
  start,
  onNext,
}: {
  /** What was searched: its name, or its code. */
  start: string
  onNext: (title: Title) => void
}) {
  const [typed, setTyped] = useState(() => handTitleStart(start))
  const [tried, setTried] = useState(false)
  const errors = handTitleErrors(typed)
  return (
    <form
      noValidate
      className={FORM_SHEET_FORM}
      onSubmit={(event) => {
        event.preventDefault()
        setTried(true)
        if (!errors.name && !errors.isin) onNext(handTitle(typed))
      }}
    >
      <FormSheetBody className="pt-1 pb-2">
        <HandTitleFields
          typed={typed}
          onChange={setTyped}
          errors={tried ? errors : {}}
        />
      </FormSheetBody>
      <FormSheetFooter>
        <Button type="submit" className={FORM_SHEET_KEY}>
          Suivant
        </Button>
      </FormSheetFooter>
    </form>
  )
}
