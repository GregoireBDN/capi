import { connectedLabel, inOrder } from '@capi/shared/bank-connection'
import type { Feeds } from '@capi/shared/bank-connection'
import { cn, IconDisc } from '@capi/ui'
import { ChevronDownIcon } from 'lucide-react'
import type { AccountDto, BankConnectionDto } from '#/api'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'

const NONE = ''

/** Each account of the bank, and the one it feeds in Capi: the whole row. */
export function FeedRows({
  connection,
  accounts,
  feeds,
  disabled,
  onChange,
}: {
  connection: BankConnectionDto
  accounts: readonly AccountDto[]
  feeds: Feeds
  disabled: boolean
  onChange: (connectedAccountId: string, accountId: string | null) => void
}) {
  return (
    <ul className="card-surface rounded-card space-y-1 p-2">
      {inOrder(connection.accounts).map((opened) => {
        const label = connectedLabel(opened, connection.accounts)
        const euros = opened.currency === 'EUR'
        const fed = accounts.find(({ id }) => id === feeds[opened.id])
        const { icon: Icon } =
          ACCOUNT_TYPE_ICONS[opened.kind === 'savings' ? 'savings' : 'checking']
        return (
          <li
            key={opened.id}
            className="focus-within:ring-ring/50 rounded-control relative flex min-h-14 items-center gap-3 px-2 py-1 text-sm focus-within:ring-[3px]"
          >
            <IconDisc
              size="lg"
              color={fed ? 'var(--primary)' : null}
              tone={fed ? 'solid' : 'muted'}
            >
              <Icon />
            </IconDisc>
            <span aria-hidden className="min-w-0 flex-1">
              <span className="text-muted-foreground block truncate text-xs">
                {label} · {connection.bankName}
              </span>
              <span
                className={cn(
                  'block truncate font-semibold',
                  !fed && 'text-muted-foreground',
                )}
              >
                {fed ? fed.name : euros ? 'Aucun' : `En ${opened.currency}`}
              </span>
            </span>
            {euros && (
              <>
                <ChevronDownIcon
                  aria-hidden
                  className="text-muted-foreground size-4 shrink-0"
                />
                {/* The system's own list, over the whole row. */}
                <select
                  aria-label={`${label} : compte à mettre à jour`}
                  data-saves-itself=""
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                  value={fed?.id ?? NONE}
                  disabled={disabled}
                  onChange={(event) =>
                    onChange(opened.id, event.target.value || null)
                  }
                >
                  <option value={NONE}>Aucun</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
              </>
            )}
          </li>
        )
      })}
    </ul>
  )
}
