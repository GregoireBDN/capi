import { cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ChevronRightIcon,
  FileUpIcon,
  HandshakeIcon,
  InboxIcon,
  LineChartIcon,
  NotebookPenIcon,
  PencilLineIcon,
  RefreshCwIcon,
  RepeatIcon,
  TargetIcon,
} from 'lucide-react'
import { cloneElement } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { REVIEW_SEARCH } from '#/components/transactions/search'
import { formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { plural } from '#/lib/plural'
import { ROUTES } from '#/lib/routes'
import { dashboardTodosQuery } from '#/components/dashboard/queries'
import type { Todo } from '#/components/dashboard/glance'

const monthName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})

/** `2026-10` → « octobre ». */
export function formatMonthName(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number)
  return monthName.format(new Date(Date.UTC(year, monthNumber - 1, 1)))
}

/** The icon badges' tones: what blocks the figures in amber, the rest calm. */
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
  /** Said on hover and to screen readers, never shown: few words. */
  subtitle?: string
  /** A short fact at the row's end (a renewal's date). */
  aside?: string
  link: ReactNode
}

function view(todo: Todo, today: string): TodoView {
  const year = today.slice(0, 4)
  switch (todo.kind) {
    case 'import':
      return {
        key: 'import',
        icon: <FileUpIcon />,
        tone: 'warning',
        title: 'Importer un relevé',
        subtitle:
          todo.dataUntil === null
            ? 'Aucune donnée bancaire encore'
            : `Dernier relevé au ${formatShortDay(todo.dataUntil, year)}`,
        link: <Link to={ROUTES.import} />,
      }
    case 'close':
      return {
        key: 'close',
        icon: <NotebookPenIcon />,
        tone: 'warning',
        title: `Clôturer ${formatMonthName(todo.month)}`,
        subtitle:
          todo.missing > 0
            ? `${plural(todo.missing, 'compte')} à mettre à jour avant`
            : 'Bilan et clôture du mois',
        link: <Link to={ROUTES.monthReview} search={{ month: todo.month }} />,
      }
    case 'budget':
      return {
        key: 'budget',
        icon: <TargetIcon />,
        tone: 'primary',
        title: `Préparer le budget de ${formatMonthName(todo.month)}`,
        link: <Link to={ROUTES.budget} />,
      }
    case 'review':
      return {
        key: 'review',
        icon: <InboxIcon />,
        tone: 'primary',
        title: `${plural(todo.count, 'opération')} à revoir`,
        subtitle: 'Catégorie à vérifier',
        link: <Link to={ROUTES.transactions} search={REVIEW_SEARCH} />,
      }
    case 'repayment':
      return {
        key: 'repayment',
        icon: <HandshakeIcon />,
        tone: 'info',
        title:
          todo.count > 1
            ? `${plural(todo.count, 'remboursement')} à lier`
            : `${todo.contactName} t’a versé ${formatWholeEuros(todo.amountCents)}`,
        subtitle:
          todo.count > 1
            ? `Dont ${todo.contactName}, ${formatWholeEuros(todo.amountCents)}`
            : 'Un remboursement ? À lier',
        // « À revoir » opens on the repayment suggestions.
        link: <Link to={ROUTES.transactions} search={REVIEW_SEARCH} />,
      }
    case 'renewal':
      return {
        key: `renewal-${todo.id}`,
        icon: <RefreshCwIcon />,
        tone: 'info',
        title: todo.name,
        subtitle: `Se renouvelle le ${formatShortDay(todo.renewalDate, year)}`,
        aside: formatShortDay(todo.renewalDate, year),
        link: <Link to={ROUTES.subscriptions} />,
      }
    case 'subscriptions':
      return {
        key: 'subscriptions',
        icon: <RepeatIcon />,
        tone: 'info',
        title:
          todo.count > 1
            ? `${todo.count} abonnements détectés`
            : 'Un abonnement détecté',
        subtitle: 'À confirmer ou écarter',
        link: <Link to={ROUTES.subscriptions} />,
      }
    case 'balances':
      // « Solde seul » accounts (#775): « Mes soldes », all at once.
      return {
        key: 'balances',
        icon: <PencilLineIcon />,
        tone: 'warning',
        title: 'Mes soldes',
        subtitle: `${plural(todo.count, 'solde')} à mettre à jour`,
        link: <Link to={ROUTES.accounts} search={{ soldes: true }} />,
      }
    case 'values':
      return {
        key: 'values',
        icon: <LineChartIcon />,
        tone: 'info',
        title:
          todo.count > 1
            ? `${todo.count} placements à mettre à jour`
            : 'Un placement à mettre à jour',
        subtitle: 'Valeur ancienne',
        link: <Link to={ROUTES.accounts} />,
      }
  }
}

/**
 * What is waiting (#949, the owner's ask 2026-12-11): the same tasks the
 * dashboard's « À faire » card showed (#405, #495), now kept away from the
 * dashboard, which stays calm. One quiet row each, its icon in its tone, a
 * tap opening the page where it is done. Nothing when all is done.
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
    <ul aria-label="À faire" className={cn('space-y-1', className)}>
      {rows.map((row) => (
        <li key={row.key}>
          {cloneElement(
            row.link as ReactElement<{
              children?: ReactNode
              className?: string
              title?: string
            }>,
            {
              title: row.subtitle,
              className:
                'hover:bg-muted/60 focus-visible:ring-ring flex min-h-[44px] items-center gap-3 rounded-lg px-2 no-underline outline-none focus-visible:ring-2',
            },
            <>
              <span
                aria-hidden
                className={cn(
                  'grid size-[30px] shrink-0 place-items-center rounded-full [&_svg]:size-[16px]',
                  TONES[row.tone],
                )}
              >
                {row.icon}
              </span>
              <span className="text-foreground min-w-0 flex-1 truncate text-sm">
                {row.title}
              </span>
              {row.aside && (
                <span className="text-muted-foreground shrink-0 text-xs whitespace-nowrap">
                  {row.aside}
                </span>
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
