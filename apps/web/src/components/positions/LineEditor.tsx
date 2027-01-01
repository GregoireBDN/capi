import { titlesWord } from '@capi/shared/holding'
import { shortName } from '@capi/shared/positions'
import { QUESTIONS } from '@capi/shared/questions'
import {
  handTitle,
  handTitleErrors,
  handTitleStart,
  titleBody,
  titleDraft,
  titleFigures,
} from '@capi/shared/titles'
import type { Title, TitleDraft } from '@capi/shared/titles'
import { Button, ConfirmDialog } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Trash2Icon } from 'lucide-react'
import { useState } from 'react'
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
import { HoldingCard, HoldingsList } from '#/components/steps'
import { toast } from '#/lib/toast'
import {
  afterPositionsChanged,
  positionsQuery,
  removeLine,
  upsertLine,
} from './queries'
import { TitleBadge } from './TitleBadge'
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
  line,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId: string
  /** The title to correct, or undefined to add one. */
  line?: PositionLineDto
}) {
  const positions = useQuery({ ...positionsQuery(accountId), enabled: open })
  const [typed, setTyped] = useState('')
  const [byHand, setByHand] = useState(false)
  const [draft, setDraft] = useState(() => line && titleDraft(line, line))
  const [confirmOpen, setConfirmOpen] = useState(false)
  // A fresh form on every opening, before the panel is drawn.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setTyped('')
      setByHand(false)
      setDraft(line && titleDraft(line, line))
    }
  }
  const lineOf = (isin?: string) =>
    positions.data?.lines.find((one) => one.isin === isin)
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
  const pick = (title: Title) => {
    save.reset()
    setDraft(titleDraft(title, lineOf(title.isin)))
  }

  const page: HalfSheetPage | undefined = draft
    ? undefined
    : byHand
      ? {
          title: 'Son nom et son code',
          onBack: () => setByHand(false),
          content: <HandTitlePage start={typed} onNext={pick} />,
        }
      : {
          title: 'Ajouter un titre',
          tall: true,
          content: (
            <SearchPage
              typed={typed}
              onType={setTyped}
              onPick={pick}
              onByHand={() => setByHand(true)}
            />
          ),
        }

  return (
    <>
      <HalfFormSheet
        open={open}
        onClose={close}
        title="Combien tu en as ?"
        description="Ce que le compte contient à partir d’aujourd’hui."
        onBack={line ? undefined : () => setDraft(undefined)}
        loading={save.isPending}
        disabled={!draft || !titleFigures(draft).ready}
        saveLabel={held ? undefined : 'Ajouter'}
        page={page}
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
          <HoldingCard
            badge={<TitleBadge title={draft.title} big />}
            name={shortName(draft.title.name)}
            unit={titlesWord(titleFigures(draft).quantity)}
            value={draft.quantity}
            onChange={(quantity) => setDraft({ ...draft, quantity })}
            failure={save.isError ? 'Pas enregistré, réessaie' : null}
          >
            <TitleRows draft={draft} onChange={setDraft} withPaid />
          </HoldingCard>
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

/** Which title: its name searched, the most common ones before that. */
function SearchPage({
  typed,
  onType,
  onPick,
  onByHand,
}: {
  typed: string
  onType: (typed: string) => void
  onPick: (title: Title) => void
  onByHand: () => void
}) {
  const { found, waiting, failed } = useSecuritySearch(typed)
  return (
    <SheetScroll className="space-y-4 px-4 pt-1 pb-4">
      <HoldingsList
        held={[]}
        onOpen={() => undefined}
        search={{
          placeholder: 'Une action, un ETF…',
          typed,
          onType,
          found: found.map((title) => ({
            id: title.isin,
            badge: <TitleBadge title={title} />,
            name: shortName(title.name),
          })),
          waiting,
          failed,
          onPick: (isin) => onPick(found.find((one) => one.isin === isin)!),
          otherwise: {
            label: 'Pas trouvé ? L’ajouter à la main',
            onSelect: onByHand,
          },
        }}
      />
    </SheetScroll>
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
