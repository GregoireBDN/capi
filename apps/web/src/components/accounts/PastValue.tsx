import { SNAPSHOT_WORDS, valueRemoval } from '@capi/shared/account-values'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { useState } from 'react'
import type { AccountDto, SnapshotDto } from '#/api/types.gen'
import { accountBadge } from '#/components/shared'
import { HalfFormSheet, MoneyCard } from '#/components/sheets'
import { removalKey, RemovalDialog } from './SnapshotRemoval'

/**
 * A value of the past in a PEA or a compte-titres (#1955, the owner: « il ne
 * faut plus pouvoir juste rentrer le solde »): read, never typed over. Only
 * what was typed before, or the statement behind the value, is deleted.
 */
export function PastValue({
  account,
  snapshot,
  statement,
  onBack,
}: {
  account: AccountDto
  snapshot: SnapshotDto
  /** The value comes from a statement of the titles (#1281). */
  statement: boolean
  onBack: () => void
}) {
  const [asking, setAsking] = useState(false)
  const removal = valueRemoval(snapshot.source, statement)
  if (!removal) return null
  const title = `Valeur du ${formatCalendarDate(snapshot.date)}`
  const { contributionsCents: invested, note } = snapshot
  return (
    <>
      <HalfFormSheet
        open
        onClose={onBack}
        title={title}
        description={SNAPSHOT_WORDS.value.label}
        card
        loading={false}
        main={removalKey(removal)}
        onSubmit={() => setAsking(true)}
      >
        <MoneyCard
          badge={accountBadge(account.type)}
          name={account.name}
          gesture={title}
          facts={
            invested === null
              ? []
              : [{ label: 'Investi', value: formatCents(invested) }]
          }
        >
          <p className="font-figure py-4 text-center text-[50px] leading-none whitespace-nowrap">
            {formatCents(snapshot.valueCents)}
          </p>
        </MoneyCard>
        {note && <p className="px-2 break-words">{note}</p>}
      </HalfFormSheet>
      <RemovalDialog
        removal={removal}
        accountId={account.id}
        snapshot={snapshot}
        open={asking}
        onOpenChange={setAsking}
        onRemoved={onBack}
      />
    </>
  )
}
