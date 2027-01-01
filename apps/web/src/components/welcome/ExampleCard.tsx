import { formatWholeEuros } from '@capi/shared/money'
import { EXAMPLE_PEEK } from '@capi/shared/welcome-deck'
import { IconDisc, SplitBar } from '@capi/ui'
import {
  ArrowRightIcon,
  HouseIcon,
  ShoppingCartIcon,
  SmileIcon,
} from 'lucide-react'
import { useState } from 'react'
import { TONE_COLORS } from '#/components/shared'
import { seeExample } from '#/lib/example'
import { toast } from '#/lib/toast'

const ICONS = { home: HouseIcon, cart: ShoppingCartIcon, fun: SmileIcon }

/** A month in Capi, as the phone of the card shows it. */
function PeekScreen() {
  const { label, cents, rows } = EXAMPLE_PEEK
  const shown = rows.reduce((sum, row) => sum + row.cents, 0)
  const parts = [
    ...rows.map((row) => ({ value: row.cents, color: TONE_COLORS[row.tone] })),
    {
      value: cents - shown,
      color: 'var(--primary)',
      fill: 'pale' as const,
    },
  ]
  return (
    <>
      <span className="text-muted-foreground block text-[13px]">{label}</span>
      <span className="font-figure mt-0.5 mb-2 block text-[46px] leading-none">
        {formatWholeEuros(cents)}
      </span>
      <SplitBar parts={parts} size="lg" gap className="mb-2" />
      {rows.map((row) => {
        const Icon = ICONS[row.icon]
        return (
          <span
            key={row.label}
            className="flex min-h-[42px] items-center gap-2 text-[14px] font-semibold"
          >
            <IconDisc color={TONE_COLORS[row.tone]} tone="tint" size="sm">
              <Icon />
            </IconDisc>
            <span className="flex-1">{row.label}</span>
            <span className="tabular-nums">{formatWholeEuros(row.cents)}</span>
          </span>
        )
      })}
    </>
  )
}

/**
 * « Voir un exemple » (#1538), up front (#1910, the owner's « Un téléphone
 * penché », 2027-01-01): a white card over the three ways, all of it the
 * key, and a phone leaning in it with a month in Capi. Opens the example:
 * Capi full of made-up figures, apart from the user's own.
 */
export function ExampleCard() {
  const [opening, setOpening] = useState(false)
  return (
    <button
      type="button"
      aria-label="Voir un exemple"
      aria-busy={opening}
      disabled={opening}
      onClick={() => {
        setOpening(true)
        seeExample().catch(() => {
          setOpening(false)
          toast.error('Exemple pas ouvert, réessayez')
        })
      }}
      className="welcome-peek card-surface focus-visible:ring-ring/50 relative block h-[clamp(176px,25svh,236px)] w-full shrink-0 overflow-hidden rounded-[30px] text-left outline-none transition-transform duration-150 focus-visible:ring-[3px] active:scale-[0.98] motion-reduce:transition-none"
    >
      <span className="absolute inset-y-0 z-10 left-4 flex w-[47%] flex-col items-start justify-center gap-4 text-[20px] leading-[1.08] font-semibold tracking-tight text-balance min-[390px]:left-5 min-[390px]:text-[24px]">
        Regarde ce que ça donne
        <span className="bg-primary text-primary-foreground flex h-[46px] items-center gap-1.5 rounded-full px-3 text-[14.5px] tracking-normal whitespace-nowrap min-[390px]:px-4 min-[390px]:text-[16px]">
          <span className="cap-trim">Voir un exemple</span>
          <ArrowRightIcon aria-hidden className="size-[18px]" />
        </span>
      </span>
      <span
        aria-hidden
        className="welcome-peek-phone bg-background text-foreground absolute top-[26px] left-[60%] block h-[400px] w-[248px] rounded-[34px] border-[7px] border-[#14161c] px-3.5 py-5 min-[390px]:left-[56%]"
      >
        <PeekScreen />
      </span>
    </button>
  )
}
