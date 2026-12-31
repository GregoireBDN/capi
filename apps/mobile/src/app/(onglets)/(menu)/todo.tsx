import type { Todo } from '@capi/shared/todos'
import { useQuery } from '@tanstack/react-query'
import { ListChecks } from 'lucide-react-native'
import { useCallback, useRef } from 'react'
import type { ComponentRef } from 'react'
import { View } from 'react-native'
import type { ScrollView } from 'react-native'
import { useWaitingDocuments } from '#/filing/waiting'
import { todosQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Steps } from '#/todos/Steps'
import { tasksOf } from '#/todos/tasks-of'
import { LoadError } from '#/ui/LoadError'

/**
 * « À faire » (#949), step by step since #1868: one task at a time on its
 * white card, done on the spot, under the row of their icons. Reached from
 * Menu, whose tab carries the count; the dashboard stays calm.
 */
export default function Todos() {
  const theme = useTheme()
  const query = useQuery(todosQuery)
  const documents = useWaitingDocuments()
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const scrollTo = useCallback(
    (y: number) => scroll.current?.scrollTo({ y, animated: true }),
    [],
  )
  if (query.isError && !query.data)
    return (
      <LoadError
        error={query.error}
        busy={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    )
  return (
    <Screen typed scroll={scroll}>
      <PageHeader
        title="À faire"
        icon={ListChecks}
        back={{ label: 'Menu', href: '/menu' }}
      />
      {query.data ? (
        // Each kind carries its own fields (`Todo`); the DTO lists them all
        // as optional.
        <Steps
          tasks={tasksOf(query.data.todos as Todo[], documents)}
          scrollTo={scrollTo}
        />
      ) : (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 340,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
    </Screen>
  )
}
