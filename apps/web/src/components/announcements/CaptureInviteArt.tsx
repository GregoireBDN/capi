import { IconDisc } from '@capi/ui'
import { CAPTURE_INVITE_LINES } from '@capi/shared/capture-invite'
import {
  CheckIcon,
  CoffeeIcon,
  ShoppingBasketIcon,
  TrainFrontIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

type Line = (typeof CAPTURE_INVITE_LINES)[number]

const ICONS: Record<Line['icon'], LucideIcon> = {
  coffee: CoffeeIcon,
  basket: ShoppingBasketIcon,
  train: TrainFrontIcon,
}
const COLORS = {
  chart2: 'var(--chart-2)',
  chart3: 'var(--chart-3)',
  chart7: 'var(--chart-7)',
} as const satisfies Record<Line['tone'], string>

/** The older ones sink into the blue behind the last. */
const DEPTHS = ['', 'scale-[0.94] opacity-70', 'scale-[0.88] opacity-40']

/** Purchases already noted by themselves (#1866): never an amount. */
export function CaptureInviteArt() {
  return (
    <div aria-hidden className="mx-auto w-full max-w-sm space-y-2.5">
      {CAPTURE_INVITE_LINES.map(({ icon, name, tone }, i) => {
        const Icon = ICONS[icon]
        return (
          <div
            key={name}
            className={`shadow-glass-md flex items-center gap-3 rounded-[1.2rem] bg-white p-3 text-[#14161c] ${DEPTHS[i]}`}
          >
            <IconDisc color={COLORS[tone]} tone="solid" shape="tile" size="xl">
              <Icon />
            </IconDisc>
            <span className="flex-1 font-medium">{name}</span>
            <span className="grid size-7 place-items-center rounded-full bg-(--w-blue) text-white">
              <CheckIcon className="size-4" strokeWidth={3} />
            </span>
          </div>
        )
      })}
    </div>
  )
}
