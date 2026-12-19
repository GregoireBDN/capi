import {
  SegmentedControl,
  SegmentedControlItem,
  Sheet,
  SheetBar,
  SheetContent,
} from '@capi/ui'
import { useMemo, useState } from 'react'
import type { ContactOwedDto, ExpectedRepaymentDto } from '#/api/types.gen'
import { formatMonth } from '#/lib/calendar'
import { formatCents } from '#/lib/money'
import { monthWord } from './format'
import { StartPicker, StartRow } from './RefundStart'
import {
  periodOf,
  RecapPreview,
  ShareFilesButton,
  useRecapFiles,
} from './TransferShare'
import { defaultFrom, startChoices, transferRecap } from './transfer-recap'

/** What the picture details: the month, all that is still open, a day. */
type Scope = 'month' | 'all' | 'day'

/**
 * « Envoyer à Camille » (#1213, the owner, 2026-12-19: « on va
 * sélectionner une date qui va nous permettre de générer une image »): a
 * step of its own, from the bottom, over the refund. He picks what the
 * person will see (the month, all that is still open, or from a day), sees
 * the picture as it will be sent, then shares it. The total never changes:
 * only how much of it is detailed.
 */
export function SendSheet({
  open,
  onOpenChange,
  name,
  detail,
  charges,
  ticks,
  month,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  name: string
  detail: ContactOwedDto
  charges: readonly ExpectedRepaymentDto[]
  ticks: ReadonlySet<string>
  /** `YYYY-MM`, the current month in Paris. */
  month: string
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="data-[side=bottom]:pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <SheetBar title={`Envoyer à ${name}`} />
        {open && (
          <SendBody
            name={name}
            detail={detail}
            charges={charges}
            ticks={ticks}
            month={month}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function SendBody({
  name,
  detail,
  charges,
  ticks,
  month,
}: {
  name: string
  detail: ContactOwedDto
  charges: readonly ExpectedRepaymentDto[]
  ticks: ReadonlySet<string>
  month: string
}) {
  const start = `${month}-01`
  const oldest = defaultFrom(detail)
  const choices = useMemo(() => startChoices(detail), [detail])
  const [scope, setScope] = useState<Scope>('month')
  const [day, setDay] = useState<string | null>(null)
  const picking = scope === 'day' && day === null
  const from =
    scope === 'all'
      ? (oldest ?? start)
      : scope === 'day'
        ? (day ?? start)
        : start
  const recap = useMemo(
    () => transferRecap(detail, charges, { ticks, from }),
    [detail, charges, ticks, from],
  )
  const period = scope === 'month' ? formatMonth(month) : periodOf(from)
  const picture = useMemo(
    () => ({ recap, name, period }),
    [recap, name, period],
  )
  const files = useRecapFiles(picture)
  return (
    <div className="max-h-[75svh] space-y-4 overflow-y-auto px-4 pb-2">
      <section aria-label={`Ce que ${name} verra`} className="space-y-2">
        <h3 className="text-muted-foreground text-sm font-semibold">
          Ce que {name} verra
        </h3>
        <SegmentedControl
          fullWidth
          aria-label={`Ce que ${name} verra`}
          value={scope}
          onValueChange={(next) => {
            setScope(next)
            if (next === 'day') setDay(null)
          }}
        >
          <SegmentedControlItem value="month">
            {capital(monthWord(month))}
          </SegmentedControlItem>
          {oldest !== null && oldest < start && (
            <SegmentedControlItem value="all">Tout</SegmentedControlItem>
          )}
          <SegmentedControlItem value="day">Une date</SegmentedControlItem>
        </SegmentedControl>
      </section>
      {picking ? (
        <StartPicker from={null} choices={choices} onChoose={setDay} />
      ) : (
        <>
          {scope === 'day' && day !== null && (
            <StartRow
              from={day}
              choices={choices}
              onPick={() => setDay(null)}
            />
          )}
          <RecapPreview files={files} />
          <p className="text-muted-foreground text-center text-sm">
            Le total reste {formatCents(Math.abs(recap.netCents))} : seul le
            détail change.
          </p>
          <ShareFilesButton files={files} />
        </>
      )}
    </div>
  )
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)
