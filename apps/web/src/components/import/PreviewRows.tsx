import {
  mainCategories,
  notInStatement,
  statementDecisions,
} from '@capi/shared/statement-preview'
import { previewSections } from '@capi/shared/import-preview'
import type { PreviewChoices } from '@capi/shared/import-preview'
import { Card, CardContent, CategoryIcon, IconDisc, ItemRow } from '@capi/ui'
import {
  CalendarCheckIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  CircleDashedIcon,
  CircleHelpIcon,
  HourglassIcon,
  ListChecksIcon,
  MergeIcon,
  PenLineIcon,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { CategoryDto, ImportDetailDto, ImportPreviewRowDto } from '#/api'
import { BankWaiting, TypedLines, UnreadableLines } from './AsideLines'
import { MergePayments } from './MergePayments'
import type { UnlinkChoice } from './manual-match'
import { MissingPayments, NewOperations, StoredLines } from './PreviewSections'
import { ReplacedCharges } from './ReplacedCharges'
import type { AskLine } from './use-line-sheet'

interface PreviewRowsProps extends UnlinkChoice {
  detail: ImportDetailDto
  categories: CategoryDto[]
  choices: PreviewChoices
  /** A new line tapped: its panel. */
  onLine: AskLine
  /** The preview checked again after a line was typed or put back (#433). */
  onDetail: (detail: ImportDetailDto) => void
}

/** A kind of lines of a statement, folded into one row. */
interface Fold {
  key: string
  icon: ReactNode
  /** The disc's colour. */
  color: string
  title: string
  count: number
  /** Its lines, shown once opened. */
  lines: () => ReactNode
}

const byLine = <T extends { lineNumber: number }>(a: T, b: T) =>
  a.lineNumber - b.lineNumber

/**
 * What a statement holds besides its questions (#1649): « Nouvelles » as one
 * card with its categories' discs and its count, then every other kind of
 * lines folded into one row of a card, the phone app's own. One opens at a
 * time. Nothing is written before the main key.
 */
export function PreviewRows(props: PreviewRowsProps) {
  const { detail, categories, choices } = props
  const [open, setOpen] = useState<string | null>(null)
  const preview = detail.preview!
  const { news } = previewSections(preview.rows)
  const folds = restFolds(props).filter(({ count }) => count > 0)
  const nothing =
    news.length + preview.issues.length === 0 &&
    statementDecisions(preview).length === 0 &&
    !folds.some(({ key }) => key === 'found')
  const toggle = (key: string) => setOpen(open === key ? null : key)

  return (
    <section aria-label="Opérations du relevé" className="space-y-3">
      {nothing && (
        <Card size="sm">
          <CardContent className="text-muted-foreground text-center text-sm">
            Rien de nouveau : tout est déjà enregistré.
          </CardContent>
        </Card>
      )}
      {news.length > 0 && (
        <NewsCard
          count={news.length}
          discs={mainCategories(news, choices).map(
            (id) => categories.find((category) => category.id === id) ?? null,
          )}
          open={open === 'news'}
          onToggle={() => toggle('news')}
        >
          <NewOperations
            rows={news}
            categories={categories}
            choices={choices}
            onLine={props.onLine}
          />
        </NewsCard>
      )}
      <FoldRows folds={folds} open={open} onToggle={toggle} />
    </section>
  )
}

/** The new operations: their categories' discs, how many, and › to see them. */
function NewsCard({
  count,
  discs,
  open,
  onToggle,
  children,
}: {
  count: number
  /** The main categories, null for the operations without one. */
  discs: (CategoryDto | null)[]
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  const id = useId()
  return (
    <div className="space-y-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Nouvelles, ${count}`}
        onClick={onToggle}
        className="card-surface focus-visible:ring-ring/50 flex w-full items-center gap-3 rounded-[1.25rem] px-4 py-3.5 text-left outline-none focus-visible:ring-[3px] active:scale-[0.98] max-[430px]:gap-2.5 max-[430px]:px-[16px] max-[350px]:gap-2 max-[350px]:px-[12px] motion-safe:transition-transform"
      >
        <span aria-hidden className="flex shrink-0">
          {discs.map((category, index) => (
            <span
              key={index}
              className="bg-card ring-card rounded-full ring-[3px] not-first:-ml-3 max-[350px]:nth-4:hidden"
              style={{ zIndex: index }}
            >
              {category ? (
                <CategoryIcon
                  icon={category.icon}
                  color={category.color}
                  className="size-[42px] rounded-full max-[430px]:size-[36px] max-[350px]:size-[32px]"
                />
              ) : (
                <IconDisc
                  color="var(--chart-warning)"
                  tone="tint"
                  className="size-[42px] max-[430px]:size-[36px] max-[350px]:size-[32px] [&_svg]:size-[20px]"
                >
                  <CircleDashedIcon />
                </IconDisc>
              )}
            </span>
          ))}
        </span>
        <span className="min-w-0 flex-1 truncate font-semibold max-[430px]:text-[19px]">
          Nouvelles
        </span>
        <span className="font-figure text-[26px] leading-none">{count}</span>
        <ChevronRightIcon
          aria-hidden
          className={`text-muted-foreground size-5 shrink-0 motion-safe:transition-transform ${open ? 'rotate-90' : ''}`}
        />
      </button>
      {open && <div id={id}>{children}</div>}
    </div>
  )
}

/** The other kinds of lines, one row each; the open one's lines under it. */
function FoldRows({
  folds,
  open,
  onToggle,
}: {
  folds: Fold[]
  open: string | null
  onToggle: (key: string) => void
}) {
  const list = useRef<HTMLDivElement>(null)
  // The tapped row changes card, and what was open above it folds: it keeps
  // the focus, and stays in view.
  useEffect(() => {
    list.current
      ?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')
      ?.focus()
  }, [open])
  if (folds.length === 0) return null
  const at = folds.findIndex(({ key }) => key === open)
  const rows = (some: Fold[]) =>
    some.length > 0 && (
      <div className="card-surface rounded-[1.25rem] p-1">
        {some.map(({ key, icon, color, title, count }) => (
          <ItemRow
            key={key}
            className="rounded-[1rem] px-3"
            leading={
              <IconDisc color={color} tone="tint" size="lg">
                {icon}
              </IconDisc>
            }
            title={title}
            amount={<span className="font-semibold tabular-nums">{count}</span>}
            open={key === open}
            onClick={() => onToggle(key)}
          />
        ))}
      </div>
    )
  return (
    <div ref={list} className="space-y-3">
      {rows(at < 0 ? folds : folds.slice(0, at + 1))}
      {at >= 0 && (
        <section aria-label={folds[at].title}>{folds[at].lines()}</section>
      )}
      {at >= 0 && rows(folds.slice(at + 1))}
    </div>
  )
}

/** Left aside: a file's unreadable lines, or what a bank has not confirmed. */
function asideFold({ detail, onDetail }: PreviewRowsProps): Fold {
  const issues = [...detail.preview!.issues].sort(byLine)
  if (detail.source === 'bank_connection')
    return {
      key: 'aside',
      icon: <HourglassIcon />,
      color: 'var(--chart-warning)',
      title: 'En attente',
      count: issues.length,
      lines: () => <BankWaiting issues={issues} />,
    }
  return {
    key: 'aside',
    icon: <CircleAlertIcon />,
    color: 'var(--destructive)',
    title: 'Illisibles',
    count: issues.length,
    lines: () => (
      <UnreadableLines
        issues={issues}
        importId={detail.id}
        onDetail={onDetail}
      />
    ),
  }
}

/**
 * Every kind of lines but the new ones, in the order they matter, the phone
 * app's own: the lines left aside, the payments merged with a note, the
 * subscriptions' charges replaced, the notes the file lacks, the lines typed
 * by hand, those already imported.
 */
function restFolds(props: PreviewRowsProps): Fold[] {
  const { detail, choices, onUnlinkChange, onDetail } = props
  const preview = detail.preview!
  const { found, duplicates } = previewSections(preview.rows)
  const some = (test: (row: ImportPreviewRowDto) => unknown) =>
    preview.rows.filter(test).sort(byLine)
  const replaced = some((row) => row.manualMatch?.expected)
  const typed = some((row) => row.fixedFrom)
  return [
    asideFold(props),
    {
      key: 'found',
      icon: <MergeIcon />,
      color: 'var(--chart-7)',
      title: 'Fusionnées',
      count: found.length,
      lines: () => (
        <MergePayments
          rows={found}
          choices={choices}
          onUnlinkChange={onUnlinkChange}
        />
      ),
    },
    {
      key: 'replaced',
      icon: <CalendarCheckIcon />,
      color: 'var(--chart-income)',
      title: 'Prévus trouvés',
      count: replaced.length,
      lines: () => <ReplacedCharges rows={replaced} />,
    },
    {
      key: 'unmatched',
      icon: <CircleHelpIcon />,
      color: 'var(--chart-warning)',
      title: 'Pas dans le relevé',
      count: notInStatement(preview).length,
      lines: () => <MissingPayments preview={preview} />,
    },
    {
      key: 'typed',
      icon: <PenLineIcon />,
      color: 'var(--primary)',
      title: 'Saisies à la main',
      count: typed.length,
      lines: () => (
        <TypedLines rows={typed} importId={detail.id} onDetail={onDetail} />
      ),
    },
    {
      key: 'stored',
      icon: <ListChecksIcon />,
      color: 'var(--muted-foreground)',
      title: 'Déjà là',
      count: duplicates.length,
      lines: () => (
        <StoredLines rows={duplicates} accountId={detail.accountId} />
      ),
    },
  ]
}
