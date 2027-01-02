import { SNAPSHOT_WORDS } from '@capi/shared/account-values'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { accountBadge } from '#/amount/account-badge'
import { MoneyCard } from '#/amount/MoneyCard'
import { MoneyPage } from '#/amount/MoneyPage'
import type { AccountDto, SnapshotDto } from '#/api/types.gen'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { SaveDock } from '#/ui/KeyboardDock'
import { Refused } from '#/ui/PanelParts'
import { T, TIGHT_TEXT } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { deletionOf } from './value-deletion'
import type { ValueStatement } from './value-deletion'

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
  children,
}: {
  account: AccountDto
  /** None yet: its page is not drawn. */
  snapshot: SnapshotDto | undefined
  /** The statement of the titles this day's value comes from (#1281). */
  statement?: ValueStatement
  /** ‹, and once it is deleted: the list again. */
  onBack: () => void
  /** Where the panel puts the page, and its key at the foot. */
  children: (page: ReactNode, dock: ReactNode) => ReactNode
}) {
  const theme = useTheme()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!snapshot) return children(null, null)
  const what = deletionOf(
    { accountId: account.id, snapshot, statement },
    SNAPSHOT_WORDS.value,
  )
  const { contributionsCents: invested, note } = snapshot

  async function remove({ remove: go, said }: NonNullable<typeof what>) {
    setBusy(true)
    setError(null)
    try {
      await go()
      haptic.done()
      void refreshAll()
      toast({ text: said })
      onBack()
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
    }
    setBusy(false)
  }

  return children(
    <MoneyPage foot={110}>
      <MoneyCard
        badge={accountBadge(account.type, theme)}
        name={account.name}
        gesture={`Valeur du ${formatCalendarDate(snapshot.date)}`}
        facts={
          invested === null
            ? []
            : [{ label: 'Investi', value: formatCents(invested) }]
        }
        onBack={onBack}
      >
        <T
          size={50}
          weight="figure"
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ textAlign: 'center', paddingVertical: 14 }}
        >
          {formatCents(snapshot.valueCents)}
        </T>
      </MoneyCard>
      {note && (
        <T size={17} style={{ paddingHorizontal: 8 }}>
          {note}
        </T>
      )}
    </MoneyPage>,
    what && (
      <SaveDock
        above={<Refused text={error} />}
        busy={busy}
        deleteLabel={what.label}
        onDelete={() =>
          ask({ question: what.question, run: () => void remove(what) })
        }
      />
    ),
  )
}
