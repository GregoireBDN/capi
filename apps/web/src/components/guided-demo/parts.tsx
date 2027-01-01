import type { DemoCategoryKey, DemoRow } from '@capi/shared/guided-demo-figures'
import {
  DEMO_CATEGORIES,
  DEMO_ENVELOPE,
} from '@capi/shared/guided-demo-figures'
import type { DemoTarget } from '@capi/shared/guided-demo'
import { formatCents } from '@capi/shared/money'
import { IconDisc } from '@capi/ui'
import { categoryIconComponent } from '@capi/ui/components/category-icon'
import { cn } from '@capi/ui/lib/utils'
import { CircleHelpIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ComponentProps, CSSProperties, ReactNode } from 'react'
import { useStage } from './use-stage'

/** A colour its children fill with: `var(--c)`. */
export const inColor = (color: string) => ({ '--c': color }) as CSSProperties

/** What the finger goes to and touches: it sinks under it. */
export function Spot({
  name,
  className,
  ...props
}: ComponentProps<'div'> & { name: DemoTarget }) {
  const { play } = useStage()
  return (
    <div
      data-demo={name}
      data-pressed={(play.down && play.glide?.to === name) || undefined}
      className={cn(
        'transition-transform duration-150 data-pressed:scale-[0.97]',
        className,
      )}
      {...props}
    />
  )
}

/** A figure that counts up to its value; the first one is just there. */
export function Count({
  value,
  ms,
  format,
}: {
  value: number
  ms: number
  format: (value: number) => string
}) {
  const [shown, setShown] = useState(value)
  const at = useRef(value)
  useEffect(() => {
    const from = at.current
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const share = still ? 1 : Math.min((now - start) / ms, 1)
      at.current = Math.round(from + (value - from) * (1 - (1 - share) ** 3))
      setShown(at.current)
      if (share < 1) frame = requestAnimationFrame(tick)
    }
    if (from !== value) frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, ms])
  return <>{format(shown)}</>
}

/** A category in its disc; none yet, a question mark that then turns into it. */
export function CategoryDisc({ of }: { of: DemoCategoryKey | null }) {
  const category = of && DEMO_CATEGORIES[of]
  const Icon = category ? categoryIconComponent(category.icon) : CircleHelpIcon
  return (
    <IconDisc
      key={of}
      color={category?.color}
      tone={category ? 'tint' : 'muted'}
      size="lg"
      className={cn(category && 'demo-turns')}
    >
      <Icon />
    </IconDisc>
  )
}

/** The amount of a line: money in is green. */
function Amount({ cents }: { cents: number }) {
  return (
    <b
      className={cn(
        'font-semibold whitespace-nowrap tabular-nums',
        cents > 0 && 'text-chart-delta-good',
      )}
    >
      {cents > 0 && '+'}
      {formatCents(cents)}
    </b>
  )
}

/** A line of a list: its disc, its name and a few words, its end. */
export function Line({
  disc,
  label,
  note,
  end,
}: {
  disc: ReactNode
  label: string
  note?: string
  end?: ReactNode
}) {
  return (
    <div className="flex min-h-[64px] items-center gap-[13px] px-[15px]">
      {disc}
      <div className="min-w-0 flex-1 leading-[1.25]">
        <p className="truncate font-medium">{label}</p>
        {note && (
          <p className="text-muted-foreground truncate text-[15.5px]">{note}</p>
        )}
      </div>
      {end}
    </div>
  )
}

/** An operation; `sorted` false while it has no category. */
export function Operation({
  row,
  sorted = true,
  missing = 'Sans catégorie',
}: {
  row: DemoRow
  sorted?: boolean
  /** Under its label while it has none. */
  missing?: string
}) {
  const name = row.note ?? DEMO_CATEGORIES[row.category].name
  return (
    <Line
      disc={<CategoryDisc of={sorted ? row.category : null} />}
      label={row.label}
      note={sorted ? name : missing}
      end={<Amount cents={row.cents} />}
    />
  )
}

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('card-surface rounded-[24px] py-[5px]', className)}
      {...props}
    />
  )
}

/** The top of a page: its tile, its name, the month under it. */
export function PageTop({
  icon: Icon,
  title,
  note,
}: {
  icon: LucideIcon
  title: string
  note?: string
}) {
  return (
    <div className="mb-[20px] flex items-center gap-[15px] group-data-tight/demo:mb-[14px]">
      <span className="bg-primary text-primary-foreground grid size-[60px] place-items-center rounded-[17px] [@container(height<500px)]:size-[46px]">
        <Icon className="size-[30px]" />
      </span>
      <div className="leading-[1.15]">
        <p className="text-[26px] font-semibold tracking-[-0.02em]">{title}</p>
        {note && (
          <p className="text-primary text-[18px] font-semibold">{note}</p>
        )}
      </div>
    </div>
  )
}

/** The one big figure of a page. */
export function Figure({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p
      className={cn(
        'font-figure text-[56px] leading-none whitespace-nowrap',
        className,
      )}
      {...props}
    />
  )
}

export function Label({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p
      className={cn('text-muted-foreground text-[16.5px]', className)}
      {...props}
    />
  )
}

/** A key of Capi's, as wide as what holds it. */
export const keyLook =
  'key-primary flex min-h-[52px] items-center justify-center gap-[9px] rounded-full text-[18px] font-semibold [&_svg]:size-[22px]'

/** An expense of the trip, in the envelope's colour. */
export function TripDisc({ icon }: { icon: string }) {
  const Icon = categoryIconComponent(icon)
  return (
    <IconDisc color={DEMO_ENVELOPE.color} tone="tint" size="md">
      <Icon />
    </IconDisc>
  )
}
