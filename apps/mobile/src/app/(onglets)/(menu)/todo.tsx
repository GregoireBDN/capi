import { currentDay } from '@capi/shared/calendar'
import { todoLine } from '@capi/shared/todos'
import type { Todo, TodoLine, TodoTone } from '@capi/shared/todos'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  CircleCheck,
  Files,
  FileUp,
  FolderInput,
  Handshake,
  Inbox,
  Landmark,
  LineChart,
  ListChecks,
  NotebookPen,
  PencilLine,
  RefreshCw,
  Repeat,
  Smartphone,
  Target,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { FILING } from '#/filing/leave'
import { useWaitingDocuments } from '#/filing/waiting'
import { haptic } from '#/lib/haptics'
import { todosQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { Tone } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { CountBadge } from '#/ui/CountBadge'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { radii } from '#/lib/tokens'

/** « À revoir »: the transactions to review, every date. */
const REVIEW = '/transactions?review=true&month=all'

/** Each task's icon and the page where it is done, the web app's own. */
function place(todo: Todo): { icon: LucideIcon; to: string } {
  switch (todo.kind) {
    case 'review':
      return { icon: Inbox, to: REVIEW }
    case 'capture':
      return { icon: Smartphone, to: '/to-confirm' }
    case 'subscriptions':
      return { icon: Repeat, to: '/subscriptions' }
    case 'balances':
      return { icon: PencilLine, to: '/accounts?soldes=true' }
    case 'values':
      return { icon: LineChart, to: '/accounts' }
    case 'import':
      return { icon: FileUp, to: '/import' }
    case 'bank_consent':
      return { icon: Landmark, to: '/import' }
    case 'close':
      return { icon: NotebookPen, to: `/month-review?month=${todo.month}` }
    case 'budget':
      return { icon: Target, to: '/budget' }
    case 'repayment':
      return { icon: Handshake, to: REVIEW }
    case 'renewal':
      return { icon: RefreshCw, to: '/subscriptions' }
  }
}

/** What blocks the figures in amber, the rest calm. */
const TONES: Record<TodoTone, Tone> = {
  warning: 'warning',
  primary: 'primary',
  info: 'chart1',
}

function TaskRow({
  line: { tone, title, aside, count },
  icon,
  to,
}: {
  line: TodoLine
  icon: LucideIcon
  to: string
}) {
  const theme = useTheme()
  return (
    <Row
      card
      leading={<Disc icon={icon} color={theme[TONES[tone]]} size={40} />}
      title={title}
      subtitle={aside}
      trailing={count === undefined ? undefined : <CountBadge value={count} />}
      onPress={() => {
        haptic.open()
        router.push(to)
      }}
    />
  )
}

/**
 * « À faire » (#949): every task waiting, a card each, the most pressing
 * first (the API's order); a tap opens the page where it is done. Reached
 * from Menu, whose tab carries the count; the dashboard stays calm. The
 * documents left in « Ranger » (#1640) or in « La suite » (#1648) come first.
 */
export default function Todos() {
  const theme = useTheme()
  const query = useQuery(todosQuery)
  const documents = useWaitingDocuments()
  const today = currentDay()
  if (query.isError && !query.data)
    return (
      <LoadError
        error={query.error}
        busy={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    )
  // Each kind carries its own fields (`Todo`); the DTO lists them all as
  // optional.
  const todos = (query.data?.todos ?? []) as Todo[]
  return (
    <Screen>
      <PageHeader
        title="À faire"
        icon={ListChecks}
        back={{ label: 'Menu', href: '/menu' }}
      />
      {!query.data && (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 190,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
      {query.data && todos.length === 0 && documents.length === 0 && (
        <EmptyState
          icon={CircleCheck}
          title="Tout est à jour"
          color={theme.good}
        />
      )}
      {(documents.length > 0 || todos.length > 0) && (
        <View accessibilityLabel="À faire" style={{ gap: 11 }}>
          {documents.map(({ line, to }) => (
            <TaskRow
              key={line.key}
              line={line}
              icon={to === FILING ? FolderInput : Files}
              to={to}
            />
          ))}
          {todos.map((todo) => {
            const line = todoLine(todo, today)
            return <TaskRow key={line.key} line={line} {...place(todo)} />
          })}
        </View>
      )}
    </Screen>
  )
}
