import { Amount, CategoryIcon, IconDisc, ItemRow } from '@capi/ui'
import { CircleHelpIcon, NotebookPenIcon, SmartphoneIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import type {
  CategoryDto,
  ImportPreviewDto,
  ImportPreviewRowDto,
  ManualExpenseMatchDto,
} from '#/api'
import { CategoryPickerSheet } from '#/components/categories'
import { SectionTitle } from '#/components/shared'
import { effectiveCategoryId, isUnlinked } from './commit-payload'
import type { PreviewChoices } from './commit-payload'
import { formatShortDay } from './format'
import { FoundPaymentSheet } from './FoundPaymentSheet'
import { formatForeign, matchReasonFr } from './manual-match'

/**
 * The sections of an import preview (#1019, direction « A · Sections »,
 * 2026-12-18): a title above, one white card, one line per operation.
 */
export function PreviewSection({
  title,
  count,
  hint,
  children,
}: {
  title: string
  count?: number
  /** One short line under the title, when the title alone is not enough. */
  hint?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="space-y-2">
      <SectionTitle
        id={id}
        title={title}
        wrap
        end={
          count !== undefined && (
            <span className="text-muted-foreground tabular-nums">{count}</span>
          )
        }
      />
      {hint && (
        <p className="text-muted-foreground -mt-2 px-1 text-sm">{hint}</p>
      )}
      {children}
    </section>
  )
}

/** A section's lines, each its own white card (owner, 2026-12-18). */
export function RowsList({ children }: { children: ReactNode }) {
  return <ul className="space-y-2">{children}</ul>
}

/** A payment noted by hand (a phone capture or a typed one), as a disc. */
function ManualDisc({ captured }: { captured: boolean }) {
  return (
    <IconDisc color="var(--chart-7)" tone="tint" size="lg">
      {captured ? <SmartphoneIcon /> : <NotebookPenIcon />}
    </IconDisc>
  )
}

/** Manual and expected matches are told apart (#661 has its own panel). */
export const isFoundPayment = (row: ImportPreviewRowDto) =>
  row.status === 'new' && !!row.manualMatch && !row.manualMatch.expected

interface FoundProps {
  rows: ImportPreviewRowDto[]
  choices: PreviewChoices
  onUnlinkChange?: (lineNumber: number, unlinked: boolean) => void
}

/**
 * « Notés sur ton téléphone »: bank rows replacing a payment noted by hand,
 * which keeps its category and note; the amount noted when it differs. A
 * tap opens both amounts and « Pas le même paiement » (#1019).
 */
export function FoundPayments({ rows, choices, onUnlinkChange }: FoundProps) {
  const [opened, setOpened] = useState<ImportPreviewRowDto | null>(null)
  if (rows.length === 0) return null
  const phone = rows.every((row) => row.manualMatch!.captured)
  return (
    <PreviewSection
      title={phone ? 'Notés sur ton téléphone' : 'Déjà notés'}
      count={rows.length}
      hint="Déjà dans Capi : la ligne de la banque remplace ta note."
    >
      <RowsList>
        {rows.map((row) => {
          const match = row.manualMatch!
          return (
            <li key={row.lineNumber} data-testid={`line-${row.lineNumber}`}>
              <ItemRow
                variant="card"
                leading={<ManualDisc captured={!!match.captured} />}
                title={row.merchant ?? row.rawLabel}
                subtitle={
                  isUnlinked(row, choices)
                    ? 'Importé à part'
                    : matchReasonFr(match)
                }
                amount={
                  <Amount cents={row.amountCents} className="font-semibold" />
                }
                onClick={() => setOpened(row)}
              />
            </li>
          )
        })}
      </RowsList>
      <FoundPaymentSheet
        row={opened}
        unlinked={opened !== null && isUnlinked(opened, choices)}
        onClose={() => setOpened(null)}
        onUnlinkChange={onUnlinkChange}
      />
    </PreviewSection>
  )
}

interface NewRowProps {
  row: ImportPreviewRowDto
  categories: CategoryDto[]
  choices: PreviewChoices
  onCategoryChange: (lineNumber: number, categoryId: string) => void
  /** Under the line (a typed line's actions). */
  children?: ReactNode
}

/**
 * A new operation: its category's disc, the merchant, the day (or « À
 * classer »), the amount; a tap opens the category picker.
 */
export function NewOperationRow({
  row,
  categories,
  choices,
  onCategoryChange,
  children,
}: NewRowProps) {
  const [picking, setPicking] = useState(false)
  const categoryId = effectiveCategoryId(row, choices)
  const category = categories.find((c) => c.id === categoryId)
  const name = row.merchant ?? row.rawLabel
  return (
    <li data-testid={`line-${row.lineNumber}`}>
      <ItemRow
        variant="card"
        leading={
          <CategoryIcon
            icon={category?.icon ?? null}
            color={category?.color ?? null}
          />
        }
        title={name}
        subtitle={
          category ? (
            `${formatShortDay(row.bookingDate)} · ${category.name}`
          ) : (
            <span className="text-warning-foreground dark:text-warning font-medium">
              À classer
            </span>
          )
        }
        amount={<Amount cents={row.amountCents} className="font-semibold" />}
        aria-label={`Catégorie de « ${row.rawLabel} » : ${category?.name ?? 'À classer'}`}
        onClick={() => setPicking(true)}
      />
      {children}
      <CategoryPickerSheet
        open={picking}
        onOpenChange={setPicking}
        title="Classer dans"
        description={name}
        categories={categories}
        value={categoryId}
        onPick={(id) => onCategoryChange(row.lineNumber, id)}
      />
    </li>
  )
}

/** The payment noted by hand a row stops replacing when undone. */
const unlinkedManual = (
  rows: ImportPreviewRowDto[],
  choices: PreviewChoices,
): ManualExpenseMatchDto[] =>
  rows
    .filter((row) => isFoundPayment(row) && isUnlinked(row, choices))
    .map((row) => row.manualMatch!)

/**
 * « Pas dans le relevé »: payments noted by hand the file should have
 * replaced and did not, left to review; a phone capture was maybe declined
 * or cancelled (#1019).
 */
export function MissingPayments({
  preview,
  choices,
}: {
  preview: ImportPreviewDto
  choices: PreviewChoices
}) {
  const missing = [
    ...preview.unmatchedManual,
    ...unlinkedManual(preview.rows, choices),
  ]
  if (missing.length === 0) return null
  const year = preview.rows[0]?.bookingDate.slice(0, 4)
  return (
    <PreviewSection title="Pas dans le relevé" count={missing.length}>
      <RowsList>
        {missing.map((expense) => (
          <li key={expense.id}>
            <ItemRow
              variant="card"
              leading={
                <IconDisc color="var(--chart-warning)" tone="tint" size="lg">
                  <CircleHelpIcon />
                </IconDisc>
              }
              title={expense.rawLabel}
              subtitle={
                expense.captured
                  ? `${formatShortDay(expense.bookingDate, year)} · Refusé ?`
                  : formatShortDay(expense.bookingDate, year)
              }
              amount={
                expense.foreign ? (
                  <span className="font-semibold whitespace-nowrap tabular-nums">
                    {formatForeign(expense.foreign)}
                  </span>
                ) : (
                  <Amount
                    cents={expense.amountCents}
                    className="font-semibold"
                  />
                )
              }
            />
          </li>
        ))}
      </RowsList>
    </PreviewSection>
  )
}
