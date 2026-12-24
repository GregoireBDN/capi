import { NativeSelect, NativeSelectOption } from '@capi/ui'
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { ArrowLeftRightIcon, ArrowRightIcon } from 'lucide-react'
import { toast } from 'sonner'
import {
  cryptoMovementsControllerLink,
  investmentsControllerListMovements,
} from '#/api'
import type { AccountDto, InvestmentMovementDto } from '#/api/types.gen'
import {
  movementAmount,
  movementCoins,
  movementEditable,
  movementLink,
  movementsAbout,
  movementsSummary,
  unlinkedCount,
} from '@capi/shared/investment-movements'
import { formatCalendarDate } from '@capi/shared/money'
import { accountsQuery, unwrap } from '#/lib/queries'
import type { DetailScreen } from './AccountDetails'
import { currentDay } from '@capi/shared/calendar'

const movementsKey = ['investments', 'movements'] as const

function movementsQuery(accountId?: string) {
  return queryOptions({
    queryKey: [...movementsKey, accountId ?? 'all'] as const,
    queryFn: () =>
      unwrap(
        investmentsControllerListMovements({
          query: { accountId, months: 24 },
          throwOnError: false,
        }),
      ),
    staleTime: 0,
  })
}

/** One movement: from → to, the day and what moved, its euros. */
function MovementRow({
  movement,
  cryptoAccounts,
  editableFrom,
}: {
  movement: InvestmentMovementDto
  cryptoAccounts: readonly AccountDto[]
  editableFrom?: string
}) {
  const queryClient = useQueryClient()
  const link = useMutation({
    mutationFn: (counterpartAccountId: string | null) =>
      unwrap(
        cryptoMovementsControllerLink({
          path: { id: movement.id },
          body: { counterpartAccountId },
          throwOnError: false,
        }),
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['investments'] }),
        queryClient.invalidateQueries({
          predicate: (query) => query.queryKey.includes('performance'),
        }),
      ])
    },
    onError: () => toast.error('Le lien n’a pas pu être enregistré.'),
  })
  // The exchange is the known side; the other one is the link.
  const { exchange, linked, direction } = movementLink(movement)
  const choices = cryptoAccounts.filter((a) => a.id !== exchange?.id)
  const label = `${movement.from?.name ?? '?'} → ${movement.to?.name ?? '?'}`
  return (
    <li className="space-y-1 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <span className="min-w-[7rem] flex-1">
          <span className="block break-words">
            {movement.from?.name ?? '?'}
            <ArrowRightIcon
              className="text-muted-foreground mx-1 inline size-[0.7rem] align-[-0.05em]"
              aria-label="vers"
            />
            <span
              className={
                movement.to === null
                  ? 'text-muted-foreground italic'
                  : undefined
              }
            >
              {movement.to?.name ?? 'à lier'}
            </span>
          </span>
          <span className="text-muted-foreground block text-xs">
            {formatCalendarDate(movement.date)}
            {movement.quantity !== null && ` · ${movementCoins(movement)}`}
          </span>
        </span>
        <span className="ml-auto whitespace-nowrap tabular-nums">
          {movementAmount(movement)}
        </span>
      </div>
      {movementEditable(movement, editableFrom) && (
        <NativeSelect
          size="sm"
          aria-label={`Compte de ${label}`}
          className="w-full"
          disabled={link.isPending}
          value={linked?.id ?? ''}
          onChange={(event) => link.mutate(event.target.value || null)}
        >
          <NativeSelectOption value="">
            {direction} : à choisir
          </NativeSelectOption>
          {choices.map((account) => (
            <NativeSelectOption key={account.id} value={account.id}>
              {direction} : {account.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
    </li>
  )
}

/** The movements as a list, newest first. */
function MovementList({
  movements,
  editableFrom,
}: {
  movements: readonly InvestmentMovementDto[]
  /**
   * The exchange whose page this is: its links can be changed. Elsewhere
   * only the unlinked movements offer a choice.
   */
  editableFrom?: string
}) {
  const accounts = useQuery(accountsQuery)
  const cryptoAccounts = (accounts.data ?? []).filter(
    (account) => account.type === 'crypto' && !account.archivedAt,
  )
  return (
    <ul className="space-y-1">
      {movements.map((movement) => (
        <MovementRow
          key={movement.id}
          movement={movement}
          cryptoAccounts={cryptoAccounts}
          editableFrom={editableFrom}
        />
      ))}
    </ul>
  )
}

/**
 * Where a crypto account's money and coins came from and went (#296): the
 * bank transfers to it, the coins withdrawn to the Ledger (with the cost
 * they left with) or received from the exchange. A withdrawal or deposit
 * the app could not link picks its account here. A row of « Plus
 * d’informations » (#447), in amber while one waits to be linked; absent
 * while there is none.
 */
export function useMovementsDetail(accountId: string): DetailScreen | null {
  const movements = useQuery(movementsQuery(accountId))
  const items = movements.data?.items ?? []
  if (items.length === 0) return null
  const unlinked = unlinkedCount(items)
  return {
    id: 'movements',
    icon: ArrowLeftRightIcon,
    label: 'Mouvements',
    summary: movementsSummary(items, currentDay().slice(0, 4)),
    warning: unlinked > 0,
    description: movementsAbout(items),
    content: <MovementList movements={items} editableFrom={accountId} />,
  }
}
