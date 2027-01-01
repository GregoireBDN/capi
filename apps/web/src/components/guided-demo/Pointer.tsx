import { DEMO_WIDTHS } from '@capi/shared/guided-demo'
import { DEMO_ARROW, DEMO_HAND } from '@capi/shared/guided-demo-play'
import { DEMO_STATEMENT } from '@capi/shared/guided-demo-figures'
import { IconDisc } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { FileTextIcon } from 'lucide-react'
import { useLayoutEffect, useState } from 'react'
import type { RefObject } from 'react'
import { middleOf, useStage } from './use-stage'

/** Where it waits before its first gesture, as shares of the screen. */
const REST = { x: 0.62, y: 0.72 }

/**
 * The finger of a phone, the arrow of a computer: it goes from a place to
 * the next on a light curve (each axis at its own pace), presses, and
 * leaves once the gesture is over.
 */
export function Pointer({
  screen,
  height,
}: {
  screen: RefObject<HTMLDivElement | null>
  height: number
}) {
  const { device, play, scene } = useStage()
  const { glide, down, over, touches } = play
  const [at, setAt] = useState({
    x: DEMO_WIDTHS[device] * REST.x,
    y: height * REST.y,
  })
  useLayoutEffect(() => {
    const spot = screen.current?.querySelector<HTMLElement>(
      `[data-demo="${glide?.to}"]`,
    )
    if (spot && screen.current) setAt(middleOf(spot, screen.current))
  }, [glide, screen])
  const pace = glide?.steady ? 'linear' : undefined
  const going = (ease: string) => ({
    transition: `transform ${glide?.ms ?? 0}ms ${pace ?? ease}`,
  })
  return (
    <div
      className={cn(
        'absolute top-0 left-0 z-30 transition-opacity duration-300 motion-reduce:[&_.demo-way]:transition-none!',
        (over || scene.handless) && 'opacity-0',
      )}
    >
      <div
        className="demo-way"
        style={{
          transform: `translateX(${at.x}px)`,
          ...going('cubic-bezier(0.6, 0, 0.25, 1)'),
        }}
      >
        <div
          className="demo-way"
          style={{
            transform: `translateY(${at.y}px)`,
            ...going('cubic-bezier(0.45, 0, 0.4, 1)'),
          }}
        >
          {scene.file !== 'waiting' && scene.file !== 'given' && (
            <Sheet className="absolute -translate-1/2" />
          )}
          {touches > 0 && (
            <span
              key={touches}
              className="demo-touch bg-primary absolute -top-[30px] -left-[30px] size-[60px] rounded-full"
            />
          )}
          <Shape of={device === 'phone' ? DEMO_HAND : DEMO_ARROW} down={down} />
        </div>
      </div>
    </div>
  )
}

/** The statement as a file, where the mouse takes it. */
export function Sheet({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'bg-card flex items-center gap-[12px] rounded-[18px] px-[16px] py-[12px] text-[16px] font-semibold whitespace-nowrap shadow-xl',
        className,
      )}
    >
      <IconDisc color="var(--chart-1)" tone="tint" size="lg">
        <FileTextIcon />
      </IconDisc>
      {DEMO_STATEMENT.file}
    </div>
  )
}

function Shape({
  of,
  down,
}: {
  of: typeof DEMO_HAND | typeof DEMO_ARROW
  down: boolean
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={of.size}
      height={of.size}
      className={cn(
        'absolute overflow-visible drop-shadow-[0_5px_7px_#0f172a66] transition-transform duration-150',
        down && 'scale-[0.86]',
      )}
      style={{
        left: -of.tip.x,
        top: -of.tip.y,
        transformOrigin: `${of.tip.x}px ${of.tip.y}px`,
      }}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.5}
      stroke={of.edge}
      fill={of.fill}
    >
      <path d={of.path} />
      {'folds' in of && <path d={of.folds} fill="none" strokeWidth={1.3} />}
    </svg>
  )
}
