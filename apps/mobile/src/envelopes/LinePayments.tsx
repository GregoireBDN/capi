import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react-native'
import { useState } from 'react'
import { tickChanges } from '@capi/shared/estimate'
import { formatWholeEuros } from '@capi/shared/money'
import { displayLabel } from '@capi/shared/transaction-labels'
import type { EstimateLineDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Mark } from '#/subscriptions/Mark'
import { Card } from '#/ui/Card'
import { PanelPage } from '#/ui/PanelPage'
import { ChosenMark } from '#/ui/PanelParts'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { toastFailed } from '#/ui/Toast'
import { linkPayment, paidPickQuery, unlinkPayment } from './queries'

interface Offered {
  id: string
  label: string
  day: string
  cents: number
}

/** The expenses offered: those already counted first, then the latest. */
function useOffered(line: EstimateLineDto, search: string) {
  const expenses = useQuery(paidPickQuery(search))
  const own: Offered[] = line.payments.map((payment) => ({
    id: payment.transactionId,
    label: payment.label,
    day: payment.bookingDate,
    cents: payment.paidCents,
  }))
  const counted = own.map(({ id }) => id)
  const latest = (expenses.data ?? [])
    .filter(({ id }) => !counted.includes(id))
    .map((expense) => ({
      id: expense.id,
      label: displayLabel(expense),
      day: expense.bookingDate,
      cents: -expense.amountCents,
    }))
  const words = search.toLocaleLowerCase('fr')
  return {
    read: expenses.data !== undefined,
    rows: [
      ...own.filter(({ label }) =>
        label.toLocaleLowerCase('fr').includes(words),
      ),
      ...latest,
    ],
  }
}

/** The ticks of « Déjà payé », and « Valider » that keeps them. */
export function usePaidTicks(envelopeId: string, onDone: () => void) {
  const [line, setLine] = useState<EstimateLineDto | null>(null)
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)

  function turn(id: string) {
    haptic.choice()
    const next = new Set(ticked)
    if (!next.delete(id)) next.add(id)
    setTicked(next)
  }

  async function save() {
    if (!line) return
    setBusy(true)
    const { add, remove } = tickChanges(
      line.payments.map((own) => own.transactionId),
      ticked,
    )
    try {
      for (const id of remove) await unlinkPayment(envelopeId, id)
      for (const id of add) await linkPayment(envelopeId, line.id, id)
      haptic.done()
      onDone()
    } catch (failure) {
      haptic.refused()
      toastFailed(saveFailure(failure))
    }
    setBusy(false)
  }

  return {
    line,
    ticked,
    busy,
    turn,
    save: () => void save(),
    /** « Déjà payé » opens on what already counts. */
    start: (opened: EstimateLineDto) => {
      setLine(opened)
      setTicked(new Set(opened.payments.map((own) => own.transactionId)))
    },
  }
}

/**
 * « Déjà payé », a page of an estimate line's panel (#1706, the owner's « On
 * coche »): the latest expenses, searchable; a tick counts one as paid for
 * the line, « Valider » keeps the ticks. The owner's part counts, and the
 * envelope's money need not have paid it.
 */
export function PaidPage({
  line,
  ticked,
  color,
  onTurn,
  onBack,
}: {
  /** As it was when the page opened: a tick never moves its line. */
  line: EstimateLineDto
  ticked: ReadonlySet<string>
  /** The line's own. */
  color: string
  onTurn: (transactionId: string) => void
  onBack: () => void
}) {
  const theme = useTheme()
  const [search, setSearch] = useState('')
  const { rows, read } = useOffered(line, search.trim())
  return (
    <PanelPage
      title="Déjà payé"
      back={{ label: `Retour à ${line.label}`, onPress: onBack }}
      foot={130}
    >
      <TextField
        icon={Search}
        label="Chercher une dépense"
        value={search}
        onChange={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      {rows.length > 0 ? (
        <Card style={{ paddingVertical: 4 }}>
          {rows.map(({ id, label, day, cents }) => (
            <Row
              key={id}
              leading={
                <Mark item={{ name: label, icon: null }} color={color} />
              }
              title={label}
              subtitle={shortDay(day)}
              amount={formatWholeEuros(cents)}
              trailing={
                <ChosenMark chosen={ticked.has(id)} color={theme.good} />
              }
              ticked={ticked.has(id)}
              onPress={() => onTurn(id)}
            />
          ))}
        </Card>
      ) : (
        read && (
          <T size={16.5} color={theme.muted} style={{ textAlign: 'center' }}>
            Aucune dépense.
          </T>
        )
      )}
    </PanelPage>
  )
}
