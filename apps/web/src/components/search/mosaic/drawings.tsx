import { useId } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { CloudIcon, DumbbellIcon, MusicIcon, TvIcon } from 'lucide-react'
import { cn } from '@capi/ui'
import type { AssistantExample } from '@capi/shared/ask-capi'
import {
  MOSAIC_BARS,
  MOSAIC_CURVE,
  MOSAIC_FACE,
  MOSAIC_FACES,
  MOSAIC_LEANS,
  MOSAIC_RAYS,
  MOSAIC_REACH,
  MOSAIC_RING,
  mosaicMarks,
} from '@capi/shared/ask-mosaic'
import type { MosaicMark } from '@capi/shared/ask-mosaic'
import { brandLogoUrl } from '@capi/shared/brand-match'
import { recurringListQuery } from '#/components/subscriptions'
import { useModuleQuery } from '#/lib/modules'

/** When a part of a drawing comes, after the others (`.poster-…`). */
const nth = (at: number) => ({ '--nth': at }) as CSSProperties

interface DrawingProps {
  wide: boolean
}

function Bars({ wide }: DrawingProps) {
  const hatch = useId()
  const last = MOSAIC_BARS.length - 1
  return (
    <svg
      viewBox="0 0 174 80"
      preserveAspectRatio="none"
      className={cn(
        'absolute right-[14px] bottom-0',
        wide
          ? 'h-[84%] w-[46%] md:group-data-tall:right-[22px] md:group-data-tall:h-[56%] md:group-data-tall:w-[calc(100%-44px)]'
          : 'h-[44%] w-[calc(100%-28px)]',
      )}
    >
      <pattern
        id={hatch}
        width="7"
        height="7"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="3.6" height="7" fill="currentColor" />
      </pattern>
      {MOSAIC_BARS.map((height, at) => (
        <rect
          key={at}
          className="poster-bar"
          style={nth(at)}
          x={at * 30}
          y={80 - height * 76}
          width="24"
          // Its foot is under the tile's edge: only the top is round.
          height={height * 76 + 12}
          rx="6"
          fill={at === last ? `url(#${hatch})` : 'currentColor'}
        />
      ))}
    </svg>
  )
}

/** What the words leave to a drawing, `most` at the most. */
const room = (of: keyof typeof MOSAIC_REACH, most: string) =>
  `min(${most}, 100cqh - var(--words) + ${MOSAIC_REACH[of]}px)`

const RING = 2 * Math.PI * 42

function Ring() {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      strokeWidth="15"
      className="absolute right-[-14px] bottom-[-14cqh] aspect-square"
      style={{ height: room('ring', '150px') }}
    >
      <circle cx="50" cy="50" r="42" stroke="white" strokeOpacity=".45" />
      <circle
        className="poster-ring"
        cx="50"
        cy="50"
        r="42"
        stroke="currentColor"
        strokeLinecap="round"
        strokeDasharray={RING}
        strokeDashoffset={RING * (1 - MOSAIC_RING)}
        style={{ '--ring': RING } as CSSProperties}
        transform="rotate(-90 50 50)"
      />
    </svg>
  )
}

/** Nobody's subscription: what one may be, for who has none yet. */
const NO_MARKS = [
  { Icon: TvIcon, fill: '#14161c', ink: '#ffffff' },
  { Icon: MusicIcon, fill: '#8ff0c4', ink: '#14161c' },
  { Icon: CloudIcon, fill: '#ffffff', ink: '#14161c' },
  { Icon: DumbbellIcon, fill: '#ffd23c', ink: '#14161c' },
]

function MarkGlyph({ name, brand }: MosaicMark) {
  if (!brand)
    return (
      <span className="font-figure text-[length:min(30px,0.62*100cqi)] leading-none">
        {name.trim().charAt(0).toUpperCase()}
      </span>
    )
  const url = `url(${brandLogoUrl(brand)})`
  return (
    <span
      className="size-[56%] bg-current [mask-position:center] [mask-repeat:no-repeat] [mask-size:contain]"
      style={{ maskImage: url, WebkitMaskImage: url }}
    />
  )
}

function Marks({ wide }: DrawingProps) {
  const { data } = useModuleQuery('subscriptions', recurringListQuery)
  // Read already by the search: nothing flashes before the user's own.
  if (!data) return null
  const own = mosaicMarks(data)
  const shown =
    own.length > 0
      ? own.map((mark) => ({ ...mark, glyph: <MarkGlyph {...mark} /> }))
      : NO_MARKS.map(({ Icon, fill, ink }) => ({
          name: fill,
          fill,
          ink,
          glyph: <Icon className="size-[56%]" />,
        }))
  return (
    <div
      className={cn(
        'absolute right-[12px] bottom-[14px] flex',
        !wide && 'left-[14px]',
      )}
    >
      {shown.map(({ name, fill, ink, glyph }, at) => (
        <span
          key={`${name}-${at}`}
          className="-mr-[7px] shrink"
          style={{
            width: wide ? 48 : room('marks', '52px'),
            rotate: `${MOSAIC_LEANS[at]}deg`,
          }}
        >
          <span
            className="poster-mark grid aspect-square w-full place-items-center [container-type:inline-size] rounded-[30%]"
            style={{ ...nth(at), background: fill, color: ink }}
          >
            {glyph}
          </span>
        </span>
      ))}
    </div>
  )
}

function Curve({ wide }: DrawingProps) {
  const { width, height, line } = MOSAIC_CURVE
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={cn(
        'poster-curve absolute right-0 bottom-0',
        wide ? 'w-[60%]' : 'w-full',
      )}
      style={{
        height: wide ? '86%' : room('curve', '58cqh'),
      }}
    >
      <path d={`${line}V${height}H0Z`} fill="currentColor" fillOpacity=".28" />
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

function Faces({ wide }: DrawingProps) {
  const { width, eye, pupil, gap, down } = MOSAIC_FACE
  return (
    <svg
      viewBox="0 0 180 76"
      preserveAspectRatio="xMidYMax"
      className={cn(
        'absolute right-0 bottom-0 overflow-visible',
        wide ? 'w-1/2 max-w-[180px] md:max-w-[228px]' : 'w-full',
      )}
      // Beside the words of a wide tile, under those of another.
      style={{ height: wide ? 'min(96px, 90cqh)' : room('faces', '92px') }}
    >
      {MOSAIC_FACES.map(({ color, x, top }, at) => (
        <g key={color} className="poster-face" style={nth(at)}>
          <rect
            x={x - width / 2}
            y={top}
            width={width}
            height="200"
            rx={width / 2}
            fill={color}
          />
          <g className="poster-eyes" style={nth(at)}>
            {[-1, 1].map((side) => {
              const cx = x + (side * (eye + gap)) / 2
              const cy = top + down + eye / 2
              return (
                <g key={side}>
                  <circle cx={cx} cy={cy} r={eye / 2} fill="white" />
                  <circle cx={cx} cy={cy} r={pupil / 2} fill="#14161c" />
                </g>
              )
            })}
          </g>
        </g>
      ))}
    </svg>
  )
}

function Rays({ wide }: DrawingProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={cn(
        'absolute -right-[34px] size-[136px]',
        wide ? 'top-1/2 -translate-y-1/2' : '-bottom-[44px]',
      )}
    >
      <g className="poster-rays">
        {Array.from({ length: MOSAIC_RAYS }, (_, at) => (
          <rect
            key={at}
            x="46.4"
            y={at % 2 ? 8 : 3}
            width="7.2"
            height="44"
            rx="3.6"
            fill="currentColor"
            transform={`rotate(${(at * 360) / MOSAIC_RAYS} 50 50)`}
          />
        ))}
      </g>
    </svg>
  )
}

const DRAWINGS: Record<
  AssistantExample['drawing'],
  (props: DrawingProps) => ReactNode
> = {
  bars: Bars,
  ring: Ring,
  marks: Marks,
  curve: Curve,
  faces: Faces,
  rays: Rays,
}

/** What a tile shows under its words. */
export function Drawing({
  of,
  wide,
}: DrawingProps & { of: AssistantExample['drawing'] }) {
  const Shape = DRAWINGS[of]
  return <Shape wide={wide} />
}
