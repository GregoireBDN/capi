import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import type { AccountType, PositionLineDto } from '#/api/types.gen'
import { centsToInput, parseAmountToCents } from '@capi/shared/amounts'
import { decimalToInput, formatPrice } from '#/components/crypto'
import { currentDay } from '@capi/shared/calendar'
import { accountBadge } from '#/components/shared'
import { AmountDateSheet, useWhileOpen } from '#/components/sheets'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { lastPriceFacts, placedFacts } from '@capi/shared/panel-facts'
import { readPrice, shortName, tickerOf } from '@capi/shared/positions'
import { afterPositionsChanged, setCash, setPrice } from './queries'

/** The price of one security on a day, typed by hand (« manuel »). */
export function PriceSheet({
  open,
  onOpenChange,
  line,
  color,
  today,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  line: PositionLineDto | null
  /** The line's own among its account's (`lineColor`). */
  color: string
  today: string
}) {
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const [day, setDay] = useState(today)
  const shown = useWhileOpen(open, line)
  const shownColor = useWhileOpen(open, color)

  useEffect(() => {
    if (!open) return
    setText(line?.priceEur ? decimalToInput(line.priceEur) : '')
    setDay(today)
  }, [open, line, today])

  const price = readPrice(text)
  const save = useMutation({
    mutationFn: () => setPrice(line!.isin, day, price!),
    onSuccess: async () => {
      toast.success(
        `${formatPrice(price!)} au ${formatCalendarDate(day)} · ${shortName(line!.name)}`,
      )
      onOpenChange(false)
      await afterPositionsChanged(queryClient)
    },
    onError: () => toast.error('Cours pas enregistré, réessayez'),
  })

  return (
    <AmountDateSheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={shown ? `Cours de ${shortName(shown.name)}` : 'Cours'}
      description="Le cours d’une part en euros, d’après votre espace client ou un site de bourse."
      badge={{
        color: shownColor,
        children: (
          <span className="cap-trim tracking-tight">
            {shown && tickerOf(shown)}
          </span>
        ),
      }}
      name={shown ? shortName(shown.name) : ''}
      gesture="Prix d’une part"
      facts={shown ? lastPriceFacts(shown, today) : []}
      amount={{
        kind: 'price',
        label: 'Cours d’une part',
        value: text,
        onChange: setText,
        error:
          text.trim() !== '' && price === null
            ? 'Cours invalide (ex. 498,32)'
            : undefined,
      }}
      day={{ value: day, onChange: setDay }}
      today={today}
      disabled={price === null}
      loading={save.isPending}
      onSubmit={() => save.mutate()}
    />
  )
}

/** « Liquidités » as of today: the API dates them, so no day to choose. */
export function CashSheet({
  open,
  onOpenChange,
  account,
  cashCents,
  lines,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: { id: string; name: string; type: AccountType }
  cashCents: number
  /** What the cash is not: the account's lines. */
  lines: readonly PositionLineDto[]
}) {
  const queryClient = useQueryClient()
  const [text, setText] = useState('')

  useEffect(() => {
    if (open) setText(centsToInput(cashCents))
  }, [open, cashCents])

  const cents = parseAmountToCents(text)
  const save = useMutation({
    mutationFn: () => setCash(account.id, cents!),
    onSuccess: async (saved) => {
      toast.success(`Liquidités : ${formatCents(saved.cashCents)}`)
      onOpenChange(false)
      await afterPositionsChanged(queryClient)
    },
    onError: () => toast.error('Liquidités pas enregistrées, réessayez'),
  })

  return (
    <AmountDateSheet
      open={open}
      onClose={() => onOpenChange(false)}
      title="Liquidités"
      description="L’argent du compte qui n’est pas investi, aujourd’hui."
      badge={accountBadge(account.type)}
      name={account.name}
      gesture="Pas encore placé"
      facts={placedFacts(lines)}
      amount={{
        label: 'Pas investi aujourd’hui',
        value: text,
        onChange: setText,
      }}
      today={currentDay()}
      disabled={cents === null || cents < 0}
      loading={save.isPending}
      onSubmit={() => save.mutate()}
    />
  )
}
