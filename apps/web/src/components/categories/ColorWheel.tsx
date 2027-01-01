import { Button, cn } from '@capi/ui'
import { CheckIcon } from 'lucide-react'
import { memo, useMemo, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import {
  hueAt,
  hueName,
  turned,
  WHEEL_TONES,
  wheelArcs,
  wheelColor,
  wheelPoint,
  wheelSpot,
} from '@capi/shared/color-wheel'
import type { WheelSpot } from '@capi/shared/color-wheel'
import type { CategoryIcon } from '#/api/types.gen'
import {
  FORM_SHEET_KEY,
  FormSheetBody,
  FormSheetFooter,
} from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'
import { categoryIconComponent } from './category-icons'

/** The wheel is drawn on a square this wide, then fits its card. */
const SIZE = 300
const RING = 46
const percent = (length: number) => `${(length / SIZE) * 100}%`

/** What an arrow key turns the wheel by, in degrees. */
const KEYS: Partial<Record<string, number>> = {
  ArrowRight: 5,
  ArrowUp: 5,
  ArrowLeft: -5,
  ArrowDown: -5,
  PageUp: 30,
  PageDown: -30,
}

/** The rainbow ring: as wide as half its size, a full disc. */
export const RainbowRing = memo(function RainbowRing({
  size,
  width,
  className,
}: {
  size: number
  width: number
  className?: string
}) {
  const arcs = useMemo(() => wheelArcs(size, width), [size, width])
  return (
    <svg aria-hidden viewBox={`0 0 ${size} ${size}`} className={className}>
      {arcs.map(({ path, color }) => (
        <path
          key={path}
          d={path}
          stroke={color}
          strokeWidth={width}
          fill="none"
        />
      ))}
    </svg>
  )
})

/** The ring itself, turned by a finger, a mouse or the arrow keys. */
function Wheel({
  color,
  hue,
  icon,
  onTurn,
}: {
  color: string
  hue: number
  icon: CategoryIcon | null
  onTurn: (hue: number) => void
}) {
  const Icon = categoryIconComponent(icon)
  const knob = wheelPoint(hue, (SIZE - RING) / 2, SIZE)
  const follow = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const next = hueAt(
      event.clientX - box.left,
      event.clientY - box.top,
      box.width,
    )
    if (next !== hue) onTurn(next)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const by = KEYS[event.key]
    if (by === undefined) return
    event.preventDefault()
    onTurn(turned(hue + by))
  }
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Couleur"
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={hue}
      aria-valuetext={hueName(hue)}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        follow(event)
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          follow(event)
      }}
      className="focus-visible:outline-ring/50 relative mx-auto grid aspect-square w-full max-w-[clamp(200px,calc(100cqh-8rem),300px)] cursor-pointer touch-none place-items-center rounded-full outline-none select-none focus-visible:outline-[3px] focus-visible:outline-offset-2"
    >
      <RainbowRing size={SIZE} width={RING} className="absolute inset-0" />
      <span
        aria-hidden
        className="grid size-[41%] place-items-center rounded-full text-white"
        style={{ backgroundColor: color }}
      >
        <Icon className="size-[43%]" strokeWidth={1.8} />
      </span>
      <span
        aria-hidden
        className="absolute size-[58px] -translate-1/2 rounded-full border-[5px] border-white shadow-[0_4px_14px_rgb(0_0_0/0.28)]"
        style={{
          left: percent(knob.x),
          top: percent(knob.y),
          backgroundColor: color,
        }}
      />
    </div>
  )
}

/** The hue from the lightest to the deepest, one ringed. */
function Tones({
  spot,
  onPick,
}: {
  spot: WheelSpot
  onPick: (tone: number) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Clair ou foncé"
      className="mx-auto flex max-w-[340px] justify-between gap-3 px-1"
    >
      {WHEEL_TONES.map((label, tone) => {
        const color = wheelColor({ hue: spot.hue, tone })
        const chosen = tone === spot.tone
        return (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={chosen}
            aria-label={label}
            onClick={() => onPick(tone)}
            className={cn(
              'touch-hitbox ring-offset-card focus-visible:ring-ring grid aspect-square w-full max-w-[35px] place-items-center rounded-full ring-offset-[3px] outline-none focus-visible:ring-2',
              chosen && 'ring-[2.5px] ring-current',
            )}
            style={{ backgroundColor: color, color }}
          >
            {chosen && (
              <CheckIcon className="size-[17px] text-white" strokeWidth={3} />
            )}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Any colour (#1519, the owner's « La roue »): turned round the wheel, the
 * icon in its middle takes the colour, six tones under it make it lighter or
 * deeper; « Choisir » takes it. The app's `ColorPage`.
 */
function ColorWheelPage({
  value,
  icon,
  onPick,
}: {
  /** Kept as it is until the wheel is touched, even off the wheel. */
  value: string
  icon: CategoryIcon | null
  onPick: (color: string) => void
}) {
  const [color, setColor] = useState(value)
  // A colour does not say its hue to the degree: the finger's own is kept.
  const [spot, setSpot] = useState(() => wheelSpot(value))
  const go = (next: WheelSpot) => {
    setSpot(next)
    setColor(wheelColor(next))
  }
  return (
    <>
      {/* As tall as the form was: the wheel takes what is left of it. */}
      <FormSheetBody className="@container-size basis-0! pt-1 pb-2">
        <div className="card-surface rounded-card space-y-5 px-4 py-5">
          <Wheel
            color={color}
            hue={spot.hue}
            icon={icon}
            onTurn={(hue) => go({ ...spot, hue })}
          />
          <Tones spot={spot} onPick={(tone) => go({ ...spot, tone })} />
        </div>
      </FormSheetBody>
      <FormSheetFooter>
        <Button
          type="button"
          className={FORM_SHEET_KEY}
          onClick={() => onPick(color)}
        >
          <CheckIcon aria-hidden strokeWidth={2.6} />
          Choisir
        </Button>
      </FormSheetFooter>
    </>
  )
}

/** The wheel in the form's place, in the same panel (`HalfFormSheet`). */
export const colorWheelPage = ({
  onBack,
  onPick,
  ...shown
}: {
  value: string
  icon: CategoryIcon | null
  onBack: () => void
  onPick: (color: string) => void
}): HalfSheetPage => ({
  title: 'Couleur',
  onBack,
  content: (
    <ColorWheelPage
      {...shown}
      onPick={(color) => {
        onPick(color)
        onBack()
      }}
    />
  ),
})
