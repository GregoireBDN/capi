import { bankLogo } from '@capi/shared/bank-logos'
import { currentDay } from '@capi/shared/calendar'
import { formatForeign } from '@capi/shared/import-preview'
import {
  balanceSummary,
  balanceWords,
  comparedMonthName,
  comparisonTotals,
  inCommonWords,
  onlyInCapiLine,
  rowsToAdd,
} from '@capi/shared/source-comparison'
import { formatShortDay } from '@capi/shared/statements'
import { Amount, Button, Card, IconDisc, ItemRow } from '@capi/ui'
import {
  ArrowRightIcon,
  CheckIcon,
  CircleHelpIcon,
  FileUpIcon,
  LinkIcon,
  PenLineIcon,
  PlusIcon,
  ScaleIcon,
  SearchCheckIcon,
  SmartphoneIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type {
  ComparedMonthDto,
  ImportDetailDto,
  ImportPreviewRowDto,
  OnlyInCapiDto,
  SourceComparisonDto,
} from '#/api'
import { FoldSection } from './FoldSection'

/** Capi's blue for all of it; amber only for what is worth a look. */
const FINE = 'var(--primary)'
const LOOK = 'var(--chart-warning)'

const ORIGIN_ICONS = {
  imported: CircleHelpIcon,
  typed: PenLineIcon,
  captured: SmartphoneIcon,
}

const thisYear = () => currentDay().slice(0, 4)

/** One side's logo, white in both themes, over a halo of Capi's blue. */
function LogoTile({ children }: { children: ReactNode }) {
  return (
    <span className="relative z-1 grid size-[80px] shrink-0 place-items-center rounded-[24px] bg-white shadow-[0_14px_30px_-12px_color-mix(in_oklab,var(--primary)_55%,transparent)]">
      {children}
    </span>
  )
}

/** The new source: the bank's logo or its initial, a file's icon. */
function SourceMark({ detail }: { detail: ImportDetailDto }) {
  if (detail.source !== 'bank_connection')
    return <FileUpIcon className="size-[40px] text-chart-7" />
  const logo = bankLogo(detail.fileName)
  if (logo)
    return <img src={`/banks/${logo}.png`} alt="" className="size-[62px]" />
  return (
    <span className="font-figure text-[48px] leading-none text-primary">
      {detail.fileName.charAt(0).toUpperCase()}
    </span>
  )
}

/** The new source linked to Capi, and how many operations they share. */
function LinkedLogos({
  detail,
  both,
}: {
  detail: ImportDetailDto
  both: number
}) {
  return (
    <div className="flex flex-col items-center">
      <div aria-hidden className="relative flex items-center">
        <LogoTile>
          <SourceMark detail={detail} />
        </LogoTile>
        <span className="-mx-3 h-2.5 w-32 bg-[color-mix(in_oklab,var(--primary)_52%,var(--background))] max-[360px]:w-24" />
        <LogoTile>
          <img src="/brand/capi-mark.svg" alt="" className="size-[52px]" />
        </LogoTile>
        <span className="key-primary ring-background absolute left-1/2 z-2 grid size-11 -translate-x-1/2 place-items-center rounded-full ring-[5px]">
          <LinkIcon className="size-5" strokeWidth={2.6} />
        </span>
      </div>
      <p className="mt-4 text-center">
        <span className="font-figure block text-[56px] leading-none">
          {both}
        </span>{' '}
        <span className="block font-medium">{inCommonWords(both)}</span>
      </p>
    </div>
  )
}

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

/**
 * The step before a statement when an account changes its source (#1526,
 * « Deux logos reliés »): the new source linked to Capi and what they share,
 * then what differs, each kind folded into one row. It writes nothing:
 * « Continuer » leads to the statement, the one place that confirms.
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
  const added = rowsToAdd(detail.preview?.rows ?? [], months)
  const balance = balanceSummary(months)
  return (
    <div className="space-y-5">
      <LinkedLogos detail={detail} both={comparisonTotals(months).both} />
      <div className="space-y-2">
        {added.length > 0 && (
          <FoldSection
            icon={<PlusIcon />}
            color={FINE}
            title="À ajouter"
            count={added.length}
          >
            {added.map((row) => (
              <AddedRow key={row.lineNumber} row={row} />
            ))}
          </FoldSection>
        )}
        {onlyInCapi.length > 0 && (
          <FoldSection
            icon={<SearchCheckIcon />}
            color={LOOK}
            title="À vérifier"
            count={onlyInCapi.length}
          >
            {onlyInCapi.map((operation) => (
              <OnlyInCapiRow key={operation.id} operation={operation} />
            ))}
          </FoldSection>
        )}
        {balance.months.length > 0 && (
          <FoldSection
            icon={<ScaleIcon />}
            color={balance.agrees ? FINE : LOOK}
            title="Solde"
            count={balance.words}
          >
            <MonthBalances months={balance.months} />
          </FoldSection>
        )}
      </div>
      <div
        data-sticky-bottom-bar
        className="glass-panel short-screen:py-2 rounded-card sticky bottom-[calc(1rem+var(--page-safe-bottom,env(safe-area-inset-bottom)))] z-10 p-2"
      >
        <Button className="min-h-12 w-full" onClick={onContinue}>
          Continuer
          <ArrowRightIcon aria-hidden />
        </Button>
      </div>
    </div>
  )
}
