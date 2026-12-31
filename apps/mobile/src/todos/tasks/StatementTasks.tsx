import { currentDay } from '@capi/shared/calendar'
import { todoSub } from '@capi/shared/todos'
import type { Todo } from '@capi/shared/todos'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { goToBank } from '#/bank/consent'
import { renewConsent } from '#/bank/queries'
import { askGuide } from '#/bank-guide/ask-guide'
import { haptic } from '#/lib/haptics'
import { accountsQuery } from '#/lib/queries'
import { pale, useTheme } from '#/lib/theme'
import { useAddFiles, useFileAlone } from '#/statements/AddFiles'
import { takesImports } from '#/statements/queries'
import { Press } from '#/ui/Press'
import { TextLink } from '#/ui/TextLink'
import { TaskCard, TaskKey, TaskKeys } from '../TaskCard'

type TodoOf<TKind extends Todo['kind']> = Extract<Todo, { kind: TKind }>

/** « Relevé de la banque »: the file is chosen from the card. */
export function StatementTask({ todo }: { todo: TodoOf<'import'> }) {
  const theme = useTheme()
  const accounts = (useQuery(accountsQuery).data ?? []).filter(takesImports)
  const files = useAddFiles(accounts)
  // One file alone is read on Relevés; several open « La suite ».
  const alone = useFileAlone()
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    if (!asked || !alone) return
    setAsked(false)
    router.push('/import')
  }, [asked, alone])
  const choose = () => {
    setAsked(true)
    void files.add()
  }
  return (
    <TaskCard sub={todoSub(todo, currentDay())}>
      <Press
        sink={0.98}
        disabled={files.busy}
        accessible={false}
        onPress={choose}
        style={{
          alignSelf: 'stretch',
          height: 156,
          borderRadius: 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pale(theme.primary, theme.card, theme),
        }}
      >
        <Statement />
      </Press>
      <TaskKeys>
        <TaskKey label="Choisir le relevé" busy={files.busy} onPress={choose} />
      </TaskKeys>
      <View style={{ marginVertical: -6 }}>
        <TextLink
          label="Où trouver mon fichier ?"
          disabled={files.busy}
          onPress={() =>
            askGuide({
              bankName:
                accounts.length === 1 ? accounts[0].institution : undefined,
              onDrop: choose,
            })
          }
        />
      </View>
    </TaskCard>
  )
}

/** A statement, drawn: a white sheet and its lines, in both themes. */
function Statement() {
  return (
    <View
      style={{
        width: 104,
        height: 128,
        gap: 9,
        paddingHorizontal: 13,
        paddingVertical: 22,
        borderRadius: 12,
        backgroundColor: '#ffffff',
        boxShadow: '0 10px 20px -10px #0f172a59',
      }}
    >
      {(['54%', '100%', '100%', '70%', '100%'] as const).map((width, line) => (
        <View
          key={line}
          style={{
            width,
            height: 7,
            borderRadius: 4,
            backgroundColor: line === 0 ? '#2f63e1' : '#c9d8fb',
          }}
        />
      ))}
    </View>
  )
}

/** A bank connection to renew (#1315): off to the bank's own page. */
export function ConsentTask({ todo }: { todo: TodoOf<'bank_consent'> }) {
  const [busy, setBusy] = useState(false)
  const renew = () => {
    haptic.key()
    setBusy(true)
    void goToBank(() => renewConsent(todo.id), false).finally(() =>
      setBusy(false),
    )
  }
  return (
    <TaskCard name={todo.name} sub={todoSub(todo, currentDay())}>
      <TaskKeys>
        <TaskKey label="Renouveler" busy={busy} onPress={renew} />
      </TaskKeys>
    </TaskCard>
  )
}
