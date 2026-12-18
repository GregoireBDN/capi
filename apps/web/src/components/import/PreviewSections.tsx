import { Amount, Button, Card, CategoryIcon, IconDisc, ItemRow } from '@capi/ui'
import {
  CircleHelpIcon,
  NotebookPenIcon,
  SmartphoneIcon,
  Undo2Icon,
} from 'lucide-react'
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
import { formatForeign, matchReasonFr } from './manual-match'

/**
 * The sections of an import preview (#1019, direction « A · Sections »,
 * 2026-12-18): a title above, one white card, one line per operation.
 */
export function PreviewSection({
  title,
  count,
  children,
}: {
  title: string
  count?: number
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="space-y-2">
      <SectionTitle
        id={id}
        title={title}
        end={
          count !== undefined && (
            <span className="text-muted-foreground tabular-nums">{count}</span>
          )
        }
      />
      {children}
    </section>
  )
}

/** The white card holding a section's lines. */
export function RowsCard({ children }: { children: ReactNode }) {
  return (
    <Card className="gap-0 py-1">
      <ul>{children}</ul>
    </Card>
  )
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
 * « Paiements retrouvés »: bank rows replacing a payment noted by hand,
 * which keeps its category and note; why in a few words when the amounts
 * differ, and a key to import the row on its own instead (#1019).
 */
export function FoundPayments({ rows, choices, onUnlinkChange }: FoundProps) {
  if (rows.length === 0) return null
  return (
    <PreviewSection title="Paiements retrouvés" count={rows.length}>
      <RowsCard>
        {rows.map((row) => {
          const match = row.manualMatch!
          const unlinked = isUnlinked(row, choices)
          const label = unlinked ? 'Rétablir' : 'Défaire'
          return (
            <li key={row.lineNumber} data-testid={`line-${row.lineNumber}`}>
              <ItemRow
                leading={<ManualDisc captured={!!match.captured} />}
                title={row.merchant ?? row.rawLabel}
                subtitle={
                  unlinked
                    ? 'Importée seule'
                    : (matchReasonFr(match) ?? 'Identique')
                }
                amount={
                  <Amount cents={row.amountCents} className="font-semibold" />
                }
                trailing={
                  onUnlinkChange && (
                    <Button
                      type="button"
                      variant="secondary"
                      ghost
                      iconOnly
                      size="sm"
                      aria-label={`${label} : « ${match.rawLabel} »`}
                      aria-pressed={unlinked}
                      onClick={() => onUnlinkChange(row.lineNumber, !unlinked)}
                    >
                      <Undo2Icon className={unlinked ? '-scale-x-100' : ''} />
                    </Button>
                  )
                }
              />
            </li>
          )
        })}
      </RowsCard>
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
      <RowsCard>
        {missing.map((expense) => (
          <li key={expense.id}>
            <ItemRow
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
      </RowsCard>
    </PreviewSection>
  )
}
