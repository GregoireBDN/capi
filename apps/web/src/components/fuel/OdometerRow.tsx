import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { GaugeIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { TransactionDto } from '#/api/types.gen'
import {
  afterFuelChanged,
  odometerQuery,
  owedErrorMessage,
  setOdometer,
  useFuelShares,
} from '#/components/owed'
import { ApiRequestError } from '#/lib/queries'

/** « 87 630 », never broken. */
function odometerText(km: number): string {
  return km.toLocaleString('fr-FR')
}

/**
 * « Compteur » of a fuel fill in the editor (#965): the odometer, typed if
 * the owner wants it, saved when the field is left. Never asked: an empty
 * field, no hint, no badge. Only for an expense of a pot with a car;
 * nothing while « Essence » is off.
 */
export function OdometerRow({ item }: { item: TransactionDto }) {
  const shares = useFuelShares()
  const isFill =
    item.amountCents < 0 &&
    item.categoryId !== null &&
    (shares.data?.shares ?? []).some(
      (row) =>
        row.cars.length > 0 && row.categoryIds.includes(item.categoryId ?? ''),
    )
  const reading = useQuery({ ...odometerQuery(item.id), enabled: isFill })
  if (!isFill || !reading.data) return null
  return (
    <OdometerField
      key={reading.data.km ?? 'none'}
      transactionId={item.id}
      km={reading.data.km}
      previousKm={reading.data.previousKm}
    />
  )
}

function OdometerField({
  transactionId,
  km,
  previousKm,
}: {
  transactionId: string
  km: number | null
  previousKm: number | null
}) {
  const queryClient = useQueryClient()
  const [text, setText] = useState(km === null ? '' : String(km))
  const [focused, setFocused] = useState(false)
  const save = useMutation({
    mutationFn: (value: number | null) => setOdometer(transactionId, value),
    onSuccess: () => afterFuelChanged(queryClient),
    onError: (error) => {
      setText(km === null ? '' : String(km))
      toast.error(
        error instanceof ApiRequestError && error.status === 409
          ? `Plus bas que le relevé d’avant${previousKm === null ? '' : ` (${odometerText(previousKm)} km)`}.`
          : owedErrorMessage(error),
      )
    },
  })
  const commit = () => {
    setFocused(false)
    const value = text === '' ? null : Number(text)
    if (value !== km) save.mutate(value)
  }
  const shown = !focused && text !== '' ? odometerText(Number(text)) : text
  return (
    <label className="flex min-h-11 w-full items-center gap-3 px-3 py-1 text-sm">
      <GaugeIcon
        className="text-muted-foreground size-[0.8rem] shrink-0"
        aria-hidden="true"
      />
      <span className="shrink-0">Compteur</span>
      <span className="ml-auto flex items-baseline gap-1.5">
        <input
          aria-label="Compteur, km"
          inputMode="numeric"
          pattern="[0-9]*"
          enterKeyHint="done"
          autoComplete="off"
          placeholder="—"
          className="placeholder:text-muted-foreground w-[5.5rem] bg-transparent text-right text-base tabular-nums outline-none"
          value={shown}
          onFocus={() => setFocused(true)}
          onChange={(event) =>
            setText(event.target.value.replace(/\D/g, '').slice(0, 7))
          }
          onBlur={commit}
          data-saves-itself=""
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
          }}
        />
        <span className="text-muted-foreground">km</span>
      </span>
    </label>
  )
}
