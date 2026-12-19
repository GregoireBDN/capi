import {
  Button,
  ChoiceTiles,
  cn,
  Sheet,
  SheetBar,
  SheetContent,
  Skeleton,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, HandCoinsIcon, LandmarkIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { contactsControllerPayAhead } from '#/api'
import type { ContactOwedDto, PayAheadOptionsDto } from '#/api/types.gen'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { formatCents } from '#/lib/money'
import { unwrap } from '#/lib/queries'
import { linkAdvance, unlinkAdvance } from './AdvanceSuggestion'
import { OWED_TONE } from './DebtArrows'
import { shortDay } from './format'
import {
  afterOwedChanged,
  contactOwedQuery,
  owedErrorMessage,
  owedKeys,
  UNDO_TOAST_MS,
} from './queries'
import { StartRow, StartSheet } from './RefundStart'
import { TransferLines } from './TransferLines'
import { periodOf, RefundFigure, ShareRecapButton } from './TransferShare'
import {
  comingLines,
  defaultFrom,
  defaultTicks,
  startChoices,
  transferRecap,
} from './transfer-recap'
import type { ComingLine } from './transfer-recap'

/** « Réglé autrement »: no transfer (cash, another app). */
const OTHERWISE = 'otherwise'

function payAheadQuery(contactId: string) {
  return {
    queryKey: [...owedKeys.contact(contactId), 'pay-ahead'] as const,
    queryFn: () =>
      unwrap(
        contactsControllerPayAhead({
          path: { id: contactId },
          throwOnError: false,
        }),
      ),
  }
}

/**
 * « Voir le remboursement » from a person's page (#1178, reworked #1213,
 * the owner's « B2 · La phrase »): where it starts (« Compter à partir du »,
 * any shared expense), who owes whom as the big figure, then folded panels:
 * what each paid for the other since then, what was already repaid, what
 * was left from before, and their charges to come, this month's ticked so
 * one transfer covers the month. « Envoyer en image » hands the recap to
 * the share sheet. Once they paid, « Déjà viré ? » links their transfer to
 * the ticked charges (one tap, undone from its toast).
 */
export function PayAheadSheet({
  contactId,
  name,
  open,
  onOpenChange,
}: {
  contactId: string
  name: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  const detail = useQuery({ ...contactOwedQuery(contactId), enabled: open })
  const options = useQuery({ ...payAheadQuery(contactId), enabled: open })
  const error = detail.error ?? options.error
  // The start day picked (#1213); by default the oldest expense still
  // open, else the last one.
  const [picked, setPicked] = useState<string | undefined>(undefined)
  const [picking, setPicking] = useState(false)
  const from =
    picked ??
    (detail.data
      ? (defaultFrom(detail.data) ??
        startChoices(detail.data).at(0)?.bookingDate ??
        null)
      : null)
  const change = (next: boolean) => {
    if (!next) {
      setPicking(false)
      setPicked(undefined)
    }
    onOpenChange(next)
  }
  return (
    <Sheet open={open} onOpenChange={change}>
      <SheetContent
        side={editorSide(isMobile)}
        // The page's grey under the white panels (« blanc sur blanc », the
        // owner, 2026-12-19).
        className={cn(
          isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE,
          'data-[side=center]:bg-background data-[side=screen]:bg-background',
        )}
      >
        <SheetBar title="Le remboursement" />
        <FormSheetBody>
          {detail.data && options.data ? (
            <TransferForm
              key={options.dataUpdatedAt}
              name={name}
              detail={detail.data}
              options={options.data}
              from={from}
              onPick={() => setPicking(true)}
              onDone={() => change(false)}
            />
          ) : error ? (
            <p className="text-destructive text-sm">
              {owedErrorMessage(error)}
            </p>
          ) : (
            <Skeleton className="h-48 w-full rounded-xl" />
          )}
        </FormSheetBody>
      </SheetContent>
      {detail.data && (
        <StartSheet
          open={picking}
          onOpenChange={setPicking}
          from={from}
          choices={startChoices(detail.data)}
          onChoose={(date) => {
            setPicked(date)
            setPicking(false)
          }}
        />
      )}
    </Sheet>
  )
}

function TransferForm({
  name,
  detail,
  options,
  from,
  onPick,
  onDone,
}: {
  name: string
  detail: ContactOwedDto
  options: PayAheadOptionsDto
  from: string | null
  onPick: () => void
  onDone: () => void
}) {
  const [ticks, setTicks] = useState<Set<string>>(() =>
    defaultTicks(comingLines(options.charges)),
  )
  const recap = useMemo(
    () => transferRecap(detail, options.charges, { ticks, from }),
    [detail, options.charges, ticks, from],
  )
  const choices = useMemo(() => startChoices(detail), [detail])
  const [paid, setPaid] = useState(false)
  const nothing = choices.length === 0 && recap.coming.length === 0
  if (nothing) {
    return (
      <p className="text-muted-foreground flex items-center gap-2 text-sm">
        <CheckIcon aria-hidden className="size-4" />
        Rien à régler avec {name}.
      </p>
    )
  }
  const dueOn =
    recap.ticked
      .map((line) => line.date)
      .sort()
      .at(-1) ?? null
  return (
    <div className="space-y-4">
      <section className="card-surface space-y-3 rounded-[1.4rem] p-4">
        <RefundFigure
          name={name}
          netCents={recap.netCents}
          tickedCents={recap.tickedCents}
          dueOn={dueOn}
        />
        {choices.length > 0 && (
          <StartRow
            from={from ?? choices[0].bookingDate}
            choices={choices}
            onPick={onPick}
          />
        )}
      </section>
      <TransferLines
        recap={recap}
        name={name}
        ticks={ticks}
        onToggle={(key) =>
          setTicks((before) => {
            const next = new Set(before)
            if (!next.delete(key)) next.add(key)
            return next
          })
        }
      />
      <ShareRecapButton
        picture={{ recap, name, period: periodOf(recap.from) }}
      />
      {options.moneyIn.length > 0 && recap.ticked.length > 0 && (
        <div>
          <Button
            type="button"
            variant="secondary"
            ghost
            className="w-full"
            iconStart={<LandmarkIcon />}
            aria-expanded={paid}
            onClick={() => setPaid(!paid)}
          >
            Déjà viré ?
          </Button>
          {paid && (
            <AdvanceLink
              name={name}
              ticked={recap.ticked}
              moneyIn={options.moneyIn}
              onDone={onDone}
            />
          )}
        </div>
      )}
    </div>
  )
}

/** Their transfer (or « Réglé autrement ») pays the ticked charges ahead. */
function AdvanceLink({
  name,
  ticked,
  moneyIn,
  onDone,
}: {
  name: string
  ticked: ComingLine[]
  moneyIn: PayAheadOptionsDto['moneyIn']
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const sum = ticked.reduce((total, line) => total + line.cents, 0)
  const [source, setSource] = useState<string>(
    () =>
      moneyIn.find((row) => row.amountCents >= sum)?.transactionId ?? OTHERWISE,
  )
  const transfer = moneyIn.find((row) => row.transactionId === source)
  const over = transfer ? sum - transfer.amountCents : 0

  const link = useMutation({
    mutationFn: () =>
      linkAdvance({
        ...(transfer ? { transactionId: transfer.transactionId } : {}),
        items: ticked.map(({ charge, cents }) => ({
          recurringItemId: charge.recurringItemId,
          month: charge.month,
          amountCents: cents,
        })),
      }),
    onSuccess: async (result) => {
      onDone()
      await afterOwedChanged(queryClient)
      let undone = false
      toast.success(
        `${formatCents(result.linkedCents)} réglés d’avance par ${name}`,
        {
          duration: UNDO_TOAST_MS,
          action: {
            label: 'Annuler',
            onClick: () => {
              if (undone) return
              undone = true
              void Promise.all(result.advances.map((a) => unlinkAdvance(a.id)))
                .then(() => afterOwedChanged(queryClient))
                .catch((error: unknown) => toast.error(owedErrorMessage(error)))
            },
          },
        },
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })

  return (
    <form
      className="space-y-4 pt-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (sum > 0 && over <= 0) link.mutate()
      }}
    >
      <ChoiceTiles
        aria-label="Payé avec"
        layout="rows"
        options={[
          ...moneyIn.map((row) => ({
            value: row.transactionId,
            label: row.label,
            description: shortDay(row.bookingDate),
            icon: <LandmarkIcon />,
            trailing: (
              <span className={`font-semibold tabular-nums ${OWED_TONE}`}>
                +{formatCents(row.amountCents)}
              </span>
            ),
          })),
          {
            value: OTHERWISE,
            label: 'Réglé autrement',
            icon: <HandCoinsIcon />,
          },
        ]}
        value={source}
        onValueChange={setSource}
      />
      <Button
        type="submit"
        variant="secondary"
        className="w-full"
        iconStart={<CheckIcon />}
        disabled={sum === 0 || over > 0}
        loading={link.isPending}
      >
        {over > 0
          ? `${formatCents(over)} de plus que le virement`
          : `Réglé d’avance ${formatCents(sum)}`}
      </Button>
    </form>
  )
}
