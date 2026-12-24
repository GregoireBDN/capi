import { CountPill, cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ChevronRightIcon,
  FileUpIcon,
  HandshakeIcon,
  InboxIcon,
  LandmarkIcon,
  LineChartIcon,
  NotebookPenIcon,
  PencilLineIcon,
  RefreshCwIcon,
  RepeatIcon,
  SmartphoneIcon,
  TargetIcon,
} from 'lucide-react'
import { cloneElement } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { REVIEW_SEARCH } from '@capi/shared/transaction-search'
import { formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { ROUTES } from '#/lib/routes'
import { dashboardTodosQuery } from '#/components/dashboard'
import type { Todo } from '#/components/dashboard'

const monthName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})

/** `2026-10` → « octobre ». */
function formatMonthName(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number)
  return monthName.format(new Date(Date.UTC(year, monthNumber - 1, 1)))
}

/**
 * The icon badges' tones: what blocks the figures in amber, the rest calm.
 * A fixed 40px disc (E, #1096), so the title keeps its room on a 320px phone.
 */
const TONES = {
  warning: 'bg-warning/20 text-warning-foreground dark:text-warning',
  primary: 'bg-primary/10 text-primary',
  info: 'bg-info/15 text-info-foreground dark:text-info',
} as const

interface TodoView {
  key: string
  icon: ReactNode
  tone: keyof typeof TONES
  title: string
  /** A date or an amount under the title: no sentence. */
  aside?: string
  /** How many, as the app's count badge (`CountPill`) at the end. */
  count?: number
  link: ReactNode
}

/** The tasks that are a count of items: the same card, one table. */
type CountedKind =
  | 'review'
  | 'capture'
  | 'subscriptions'
  | 'balances'
  | 'values'
type CountedTodo = Extract<Todo, { kind: CountedKind }>
const COUNTED: Record<CountedKind, Omit<TodoView, 'key' | 'count'>> = {
  review: {
    icon: <InboxIcon />,
    tone: 'primary',
    title: 'Opérations à revoir',
    link: <Link to={ROUTES.transactions} search={REVIEW_SEARCH} />,
  },
  // Payments captured on the phone (#1017), waiting to be confirmed.
  capture: {
    icon: <SmartphoneIcon />,
    tone: 'primary',
    title: 'À confirmer',
    link: <Link to={ROUTES.toConfirm} />,
  },
  subscriptions: {
    icon: <RepeatIcon />,
    tone: 'info',
    title: 'Abonnements détectés',
    link: <Link to={ROUTES.subscriptions} />,
  },
  // « Solde seul » accounts (#775): « Mes soldes », all at once.
  balances: {
    icon: <PencilLineIcon />,
    tone: 'warning',
    title: 'Mes soldes',
    link: <Link to={ROUTES.accounts} search={{ soldes: true }} />,
  },
  values: {
    icon: <LineChartIcon />,
    tone: 'info',
    title: 'Valeur des placements',
    link: <Link to={ROUTES.accounts} />,
  },
}

const isCounted = (todo: Todo): todo is CountedTodo => todo.kind in COUNTED

function view(todo: Todo, today: string): TodoView {
  if (isCounted(todo))
    return { key: todo.kind, count: todo.count, ...COUNTED[todo.kind] }
  const year = today.slice(0, 4)
  switch (todo.kind) {
    case 'import':
      return {
        key: 'import',
        icon: <FileUpIcon />,
        tone: 'warning',
        title: 'Importer un relevé',
        // How far the bank data goes.
        aside:
          todo.dataUntil === null
            ? undefined
            : formatShortDay(todo.dataUntil, year),
        link: <Link to={ROUTES.import} />,
      }
    // A bank connection to renew (#1315): the bank asks for it again.
    case 'bank_consent':
      return {
        key: `bank-consent-${todo.id}`,
        icon: <LandmarkIcon />,
        tone: 'warning',
        title: todo.name,
        aside: todo.ended
          ? 'À renouveler'
          : `Jusqu’au ${formatShortDay(todo.endsOn, year)}`,
        link: <Link to={ROUTES.import} />,
      }
    case 'close':
      return {
        key: 'close',
        icon: <NotebookPenIcon />,
        tone: 'warning',
        title: `Clôturer ${formatMonthName(todo.month)}`,
        link: <Link to={ROUTES.monthReview} search={{ month: todo.month }} />,
      }
    case 'budget':
      return {
        key: 'budget',
        icon: <TargetIcon />,
        tone: 'primary',
        title: `Budget de ${formatMonthName(todo.month)}`,
        link: <Link to={ROUTES.budget} />,
      }
    case 'repayment':
      return {
        key: 'repayment',
        icon: <HandshakeIcon />,
        tone: 'info',
        title:
          todo.count > 1
            ? 'Remboursements à lier'
            : `Remboursement de ${todo.contactName}`,
        count: todo.count > 1 ? todo.count : undefined,
        aside: todo.count > 1 ? undefined : formatWholeEuros(todo.amountCents),
        // « À revoir » opens on the repayment suggestions.
        link: <Link to={ROUTES.transactions} search={REVIEW_SEARCH} />,
      }
    case 'renewal':
      return {
        key: `renewal-${todo.id}`,
        icon: <RefreshCwIcon />,
        tone: 'info',
        title: todo.name,
        // The day it renews.
        aside: formatShortDay(todo.renewalDate, year),
        link: <Link to={ROUTES.subscriptions} />,
      }
  }
}

/**
 * What is waiting (#949, the owner's ask 2026-12-11): the tasks the
 * dashboard's « À faire » card showed (#405, #495), now on their own
 * screen (`TodoPage`), the dashboard staying calm. One glass card a task,
 * in the API's order (the most pressing first): its icon in its tone, its
 * title, a date or an amount under it, a count as the app's badge, a tap opening the page where it is done.
 * Nothing when all is done.
 */
export function TodoList({
  todos,
  today,
  className,
}: {
  todos: Todo[]
  today: string
  className?: string
}) {
  if (todos.length === 0) return null
  const rows = todos.map((todo) => view(todo, today))
  return (
    <ul aria-label="À faire" className={cn('space-y-2.5', className)}>
      {rows.map((row) => (
        <li key={row.key}>
          {cloneElement(
            row.link as ReactElement<{
              children?: ReactNode
              className?: string
            }>,
            {
              className:
                'card-surface rounded-card focus-visible:ring-ring/50 flex min-h-16 items-center gap-3 p-3 no-underline max-[359px]:gap-2.5 outline-none focus-visible:ring-3',
            },
            <>
              <span
                aria-hidden
                className={cn(
                  'grid size-[40px] shrink-0 place-items-center rounded-full [&_svg]:size-[22px]',
                  TONES[row.tone],
                )}
              >
                {row.icon}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-foreground leading-tight font-semibold hyphens-auto [overflow-wrap:normal] max-[359px]:text-[0.875rem]">
                  {row.title}
                </span>
                {row.aside && (
                  <span className="text-muted-foreground text-sm leading-none whitespace-nowrap tabular-nums">
                    {row.aside}
                  </span>
                )}
              </span>
              {row.count !== undefined && (
                <CountPill value={row.count} label={row.title} />
              )}
              <ChevronRightIcon
                aria-hidden
                className="text-muted-foreground size-4 shrink-0"
              />
            </>,
          )}
        </li>
      ))}
    </ul>
  )
}

/**
 * The tasks waiting (`GET /api/todos`, as the MCP reads them), shared by
 * every place that signals them. Off for the admin account, which holds no
 * money (#704).
 */
export function useTodos(enabled = true): Todo[] {
  return useQuery({ ...dashboardTodosQuery, enabled }).data ?? []
}
