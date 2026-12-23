import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { PositionLineDto } from '#/api/types.gen'
import { centsToInput, parseAmountToCents } from '@capi/shared/amounts'
import {
  decimalToInput,
  formatPrice,
  parsePriceInput,
} from '#/components/crypto'
import { currentDay } from '@capi/shared/calendar'
import { AmountDateSheet, useWhileOpen } from '#/components/sheets'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { shortName } from './lines'
import { afterPositionsChanged, setCash, setPrice } from './queries'

/** The typed price as an exact decimal string, null unless above zero. */
function readPrice(text: string): string | null {
  const price = parsePriceInput(text)
  return price !== null && /[1-9]/.test(price) ? price : null
}

/** The price of one security on a day, typed by hand (« manuel »). */
export function PriceSheet({
  open,
  onOpenChange,
  line,
  today,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  line: PositionLineDto | null
  today: string
}) {
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const [day, setDay] = useState(today)
  const shown = useWhileOpen(open, line)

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
        `${shortName(line!.name)} : ${formatPrice(price!)} au ${formatCalendarDate(day)}`,
      )
      onOpenChange(false)
      await afterPositionsChanged(queryClient)
    },
    onError: () => toast.error('Impossible d’enregistrer le cours.'),
  })

  return (
    <AmountDateSheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={shown ? `Cours de ${shortName(shown.name)}` : 'Cours'}
      description="Le cours d’une part en euros, d’après votre espace client ou un site de bourse."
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
  accountId,
  cashCents,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId: string
  cashCents: number
}) {
  const queryClient = useQueryClient()
  const [text, setText] = useState('')

  useEffect(() => {
    if (open) setText(centsToInput(cashCents))
  }, [open, cashCents])

  const cents = parseAmountToCents(text)
  const save = useMutation({
    mutationFn: () => setCash(accountId, cents!),
    onSuccess: async (saved) => {
      toast.success(`Liquidités : ${formatCents(saved.cashCents)}`)
      onOpenChange(false)
      await afterPositionsChanged(queryClient)
    },
    onError: () => toast.error('Impossible d’enregistrer les liquidités.'),
  })

  return (
    <AmountDateSheet
      open={open}
      onClose={() => onOpenChange(false)}
      title="Liquidités"
      description="L’argent du compte qui n’est pas investi, aujourd’hui."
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
