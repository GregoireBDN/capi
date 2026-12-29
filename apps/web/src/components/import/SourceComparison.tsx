import { currentDay } from '@capi/shared/calendar'
import { formatForeign } from '@capi/shared/import-preview'
import {
  balanceSummary,
  balanceWords,
  comparedMonthName,
  onlyInCapiLine,
  rowsToAdd,
} from '@capi/shared/source-comparison'
import { formatShortDay } from '@capi/shared/statements'
import {
  Amount,
  Button,
  Card,
  IconDisc,
  ItemRow,
  Sheet,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import {
  ArrowRightIcon,
  CheckIcon,
  CircleHelpIcon,
  PenLineIcon,
  PlusIcon,
  SearchCheckIcon,
  SmartphoneIcon,
} from 'lucide-react'
import { useState } from 'react'
import type {
  ComparedMonthDto,
  ImportDetailDto,
  ImportPreviewRowDto,
  OnlyInCapiDto,
  SourceComparisonDto,
} from '#/api'
import {
  EditorHeader,
  HalfSheetContent,
  SheetScroll,
} from '#/components/sheets'
import { ComparisonHero } from './ComparisonHero'
import { BalanceTile, DifferenceTile } from './ComparisonTiles'

/** Capi's blue for all of it; amber only for what is worth a look. */
const FINE = 'var(--primary)'
const LOOK = 'var(--chart-warning)'

const ORIGIN_ICONS = {
  imported: CircleHelpIcon,
  typed: PenLineIcon,
  captured: SmartphoneIcon,
}

const thisYear = () => currentDay().slice(0, 4)

function AddedRow({ row }: { row: ImportPreviewRowDto }) {
  return (
    <ItemRow
      variant="card"
      leading={
        <IconDisc color={FINE} tone="tint" size="lg">
          <PlusIcon />
        </IconDisc>
      }
      title={row.merchant ?? row.rawLabel}
      subtitle={formatShortDay(row.bookingDate, thisYear())}
      amount={<Amount cents={row.amountCents} className="font-semibold" />}
    />
  )
}

/** An operation the new source does not have: kept, shown to be checked. */
function OnlyInCapiRow({ operation }: { operation: OnlyInCapiDto }) {
  const Icon = ORIGIN_ICONS[operation.origin]
  return (
    <ItemRow
      variant="card"
      leading={
        <IconDisc color={LOOK} tone="tint" size="lg">
          <Icon />
        </IconDisc>
      }
      title={operation.label}
      subtitle={onlyInCapiLine(operation, thisYear())}
      amount={
        operation.foreign ? (
          <span className="font-semibold">
            {formatForeign(operation.foreign)}
          </span>
        ) : (
          <Amount cents={operation.amountCents} className="font-semibold" />
        )
      }
    />
  )
}

/** Each month's balance: a ✓ when it agrees, else how far it is. */
function MonthBalances({ months }: { months: ComparedMonthDto[] }) {
  return (
    <Card className="gap-0 py-1.5">
      <ul>
        {months.map(({ month, balanceGapCents }) => (
          <li
            key={month}
            className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 px-4"
          >
            <span className="font-medium">
              {comparedMonthName(month, thisYear())}
            </span>
            {balanceGapCents ? (
              <span className="text-warning-foreground dark:text-warning rounded-full bg-[color-mix(in_oklab,var(--chart-warning)_22%,transparent)] px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap">
                {balanceWords(balanceGapCents)}
              </span>
            ) : (
              <IconDisc color={FINE} tone="tint" size="sm">
                <CheckIcon strokeWidth={3} aria-label={balanceWords(0)} />
              </IconDisc>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}

type Shown = 'added' | 'check' | 'balance'

const TITLES: Record<Shown, string> = {
  added: 'À ajouter',
  check: 'À vérifier',
  balance: 'Solde',
}

/**
 * The step before a statement when an account changes its source (#1526):
 * Capi and the new source and what they share on a blue card, then what
 * differs, a tile each; a tap opens its lines in a half panel. It writes
 * nothing: « Continuer » leads to the statement, the one place that confirms.
 */
export function SourceComparison({
  detail,
  comparison: { months, onlyInCapi },
  onContinue,
}: {
  detail: ImportDetailDto
  comparison: SourceComparisonDto
  onContinue: () => void
}) {
  // Read here, mounted while the panel is closed.
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(false)
  /** What the panel shows, kept while it closes. */
  const [shown, setShown] = useState<Shown>('added')
  const show = (kind: Shown) => {
    setShown(kind)
    setOpen(true)
  }
  const added = rowsToAdd(detail.preview?.rows ?? [], months)
  const balance = balanceSummary(months)
  return (
    <div className="space-y-4">
      <ComparisonHero detail={detail} months={months} />
      <div className="space-y-2">
        {added.length + onlyInCapi.length > 0 && (
          <div className="flex gap-2">
            {added.length > 0 && (
              <DifferenceTile
                fill="added"
                icon={<PlusIcon strokeWidth={2.6} />}
                title={TITLES.added}
                names={added.map((row) => row.merchant ?? row.rawLabel)}
                onOpen={() => show('added')}
              />
            )}
            {onlyInCapi.length > 0 && (
              <DifferenceTile
                fill="check"
                icon={<SearchCheckIcon />}
                title={TITLES.check}
                names={onlyInCapi.map(({ label }) => label)}
                onOpen={() => show('check')}
              />
            )}
          </div>
        )}
        {balance.months.length > 0 && (
          <BalanceTile
            months={balance.months}
            words={balance.words}
            onOpen={() => show('balance')}
          />
        )}
      </div>
      <Button className="min-h-12 w-full" onClick={onContinue}>
        Continuer
        <ArrowRightIcon aria-hidden />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <HalfSheetContent isMobile={isMobile}>
          <EditorHeader title={TITLES[shown]} />
          <SheetDescription className="sr-only">
            Ce qui diffère entre Capi et la nouvelle source
          </SheetDescription>
          <SheetScroll className="space-y-2 px-4 pt-1 pb-6">
            {shown === 'added' &&
              added.map((row) => <AddedRow key={row.lineNumber} row={row} />)}
            {shown === 'check' &&
              onlyInCapi.map((operation) => (
                <OnlyInCapiRow key={operation.id} operation={operation} />
              ))}
            {shown === 'balance' && <MonthBalances months={balance.months} />}
          </SheetScroll>
        </HalfSheetContent>
      </Sheet>
    </div>
  )
}
