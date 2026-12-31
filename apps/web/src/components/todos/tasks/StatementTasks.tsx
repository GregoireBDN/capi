import { cn } from '@capi/ui'
import { currentDay } from '@capi/shared/calendar'
import { todoSub } from '@capi/shared/todos'
import type { Todo } from '@capi/shared/todos'
import { useQuery } from '@tanstack/react-query'
import { renewConsent, useBankPage } from '#/components/bank-connections'
import { useFileDocuments } from '#/components/filing'
import { useAddFiles } from '#/components/import'
import { accountsQuery, isImportedAccount } from '#/lib/queries'
import { useTaskPlace } from '../task-place'
import { TaskCard, TaskKey } from '../TaskCard'

type TodoOf<TKind extends Todo['kind']> = Extract<Todo, { kind: TKind }>

/** « Relevé de la banque »: the file is chosen, or dropped, on the card. */
export function StatementTask({ todo }: { todo: TodoOf<'import'> }) {
  const { look } = useTaskPlace()
  const onDocuments = useFileDocuments()
  const accounts = (useQuery(accountsQuery).data ?? []).filter(
    (account) => isImportedAccount(account) && !account.archivedAt,
  )
  const files = useAddFiles({ accounts, onDocuments })
  return (
    <TaskCard sub={todoSub(todo, currentDay())}>
      <div {...files.drop} className="w-full space-y-[14px]">
        <button
          type="button"
          aria-hidden
          tabIndex={-1}
          onClick={() => files.add()}
          className={cn(
            'bg-primary/12 hover:bg-primary/18 grid w-full place-items-center rounded-[20px] transition-colors',
            look === 'phone' ? 'h-[156px]' : 'h-[176px]',
            files.over && 'bg-primary/25 hover:bg-primary/25',
          )}
        >
          <Sheet />
        </button>
        <TaskKey className="w-full" onClick={() => files.add()}>
          {files.over ? 'Déposer ici' : 'Choisir le relevé'}
        </TaskKey>
      </div>
      {files.link}
      {files.place}
    </TaskCard>
  )
}

/** A statement, drawn: a white sheet and its lines. */
function Sheet() {
  return (
    <span className="grid h-[128px] w-[104px] content-start gap-[9px] rounded-[12px] bg-white px-[13px] py-4 shadow-[0_10px_20px_-10px_rgb(15_23_42/0.35)]">
      {['54%', '100%', '100%', '70%', '100%'].map((width, line) => (
        <span
          key={line}
          style={{ width }}
          className={cn(
            'h-[7px] rounded-full',
            line === 0 ? 'bg-[#2f63e1]' : 'bg-[#c9d8fb]',
          )}
        />
      ))}
    </span>
  )
}

/** A bank connection to renew (#1315): off to the bank's own page. */
export function ConsentTask({ todo }: { todo: TodoOf<'bank_consent'> }) {
  const renew = useBankPage(renewConsent)
  return (
    <TaskCard name={todo.name} sub={todoSub(todo, currentDay())}>
      <div className="flex w-full">
        <TaskKey
          loading={renew.isPending || renew.isSuccess}
          onClick={() => renew.mutate(todo.id)}
        >
          Renouveler
        </TaskKey>
      </div>
    </TaskCard>
  )
}
