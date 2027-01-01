import { parseQuantityInput } from '@capi/shared/crypto-format'
import { WELCOME_COINS } from '@capi/shared/welcome-worth'
import { Button, FieldError } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { ChevronRightIcon } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import {
  AssetBadge,
  AssetPicker,
  holdingErrorMessage,
} from '#/components/crypto'
import type { Asset } from '#/components/crypto'
import { forgetModules } from '#/lib/module-guard'
import { cryptoAccount } from './first-account'
import { PickRow, PickRows, StepTitle } from './parts'

/**
 * A crypto account from « Tu as » (#1910): which coin, one a line or
 * searched, then how much of it. Nothing else is asked: its value comes
 * from the day's price.
 */
export function CoinStep({
  onDone,
  onBack,
}: {
  onDone: () => void
  onBack: () => void
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const router = useRouter()
  const [coin, setCoin] = useState<Asset | null>(null)
  const [typed, setTyped] = useState('')
  const made = useRef<string | null>(null)
  const quantity = parseQuantityInput(typed)
  const ready = quantity !== null && /[1-9]/.test(quantity)
  const create = useMutation({
    mutationFn: (held: Asset & { quantity: string }) =>
      cryptoAccount(queryClient, held, made),
    onSuccess: async () => {
      // Its module was switched on: the app reads it again.
      forgetModules()
      await router.invalidate()
      onDone()
    },
  })
  if (!coin) {
    return (
      <>
        <StepTitle title="Quelle crypto&nbsp;?" />
        <PickRows>
          {WELCOME_COINS.map((one) => (
            <PickRow
              key={one.id}
              label={one.name}
              leading={<AssetBadge symbol={one.symbol} size="sm" />}
              trailing={
                <ChevronRightIcon
                  aria-hidden
                  className="text-muted-foreground size-4 shrink-0"
                />
              }
              onSelect={() => setCoin(one)}
            />
          ))}
        </PickRows>
        <div className="welcome-card space-y-1.5">
          <label htmlFor={id} className="px-1 font-semibold text-[var(--w-on)]">
            Une autre&nbsp;?
          </label>
          <AssetPicker id={id} invalid={false} onPick={setCoin} />
        </div>
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          className="mt-auto sm:mt-0"
          onClick={onBack}
        >
          Retour
        </Button>
      </>
    )
  }
  const shown = typed || '0'
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault()
        if (ready) create.mutate({ ...coin, quantity })
      }}
    >
      <StepTitle title={coin.name} note="Combien tu en as ?" />
      <label className="card-surface rounded-card flex cursor-text items-baseline justify-center gap-2 px-4 py-9">
        <input
          inputMode="decimal"
          autoComplete="off"
          aria-label={`Quantité, ${coin.name}`}
          aria-invalid={create.isError || undefined}
          placeholder="0"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          style={{
            width: `${shown.length + 0.3}ch`,
            fontSize: `clamp(20px, ${Math.round(300 / shown.length)}px, 58px)`,
          }}
          className="font-figure placeholder:text-muted-foreground/50 max-w-[75%] min-w-0 bg-transparent text-center leading-none outline-none"
        />
        <span className="text-muted-foreground font-semibold">
          {coin.symbol}
        </span>
      </label>
      {create.isError && (
        <FieldError className="text-center">
          {holdingErrorMessage(create.error)}
        </FieldError>
      )}
      <div className="mt-auto grid grid-cols-2 gap-2 sm:mt-0">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          fullWidth
          disabled={create.isPending}
          onClick={() => setCoin(null)}
        >
          Retour
        </Button>
        <Button
          type="submit"
          size="lg"
          fullWidth
          disabled={!ready}
          loading={create.isPending}
        >
          Continuer
        </Button>
      </div>
    </form>
  )
}
