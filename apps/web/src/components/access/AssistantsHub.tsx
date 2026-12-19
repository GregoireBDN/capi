import { cn } from '@capi/ui/lib/utils'
import { LaptopIcon, PlusIcon, SmartphoneIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatAge } from './access-labels'
import { AssistantLogo } from './AssistantLogo'
import type { UpcomingId } from './AssistantLogo'
import type { AssistantId, AssistantState } from './assistants'

/** The background behind the drawing (being chosen, 2026-12-19). */
export type HubBackdrop = 'disc' | 'waves' | 'stars'

/** The drawing is a 100 × 100 square: Capi in the middle, two orbits. */
const CENTRE = { x: 50, y: 50 }
/** The orbit of the assistants Capi connects today. */
const NEAR = 30
/** The orbit of the ones to come, greyed. */
const FAR = 45

/** Degrees, 0 to the right, clockwise (y goes down). */
const ANGLES: Record<AssistantId, number> = {
  claude: 205,
  chatgpt: 335,
  gemini: 90,
}

const UPCOMING: readonly { id: UpcomingId; name: string; angle: number }[] = [
  { id: 'mistral', name: 'Mistral', angle: 270 },
  { id: 'grok', name: 'Grok', angle: 150 },
  { id: 'deepseek', name: 'DeepSeek', angle: 30 },
]

function at(angle: number, radius: number) {
  const rad = (angle * Math.PI) / 180
  return {
    x: CENTRE.x + radius * Math.cos(rad),
    y: CENTRE.y + radius * Math.sin(rad),
  }
}

const pct = (n: number) => `${n}%`

/** Whether the system asks for less motion (then the lines stay still). */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(true)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(query.matches)
    const change = () => setReduced(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  return reduced
}

/**
 * A link between two points. Connected: a solid blue line with a light
 * pulse running from Capi outwards (still when the system asks for less
 * motion). Not connected: a thin grey dash.
 */
function Strand({
  from,
  to,
  lit,
  moving,
  thin,
}: {
  from: { x: number; y: number }
  to: { x: number; y: number }
  lit: boolean
  moving: boolean
  thin?: boolean
}) {
  const line = {
    x1: from.x,
    y1: from.y,
    x2: to.x,
    y2: to.y,
    pathLength: 100,
    strokeLinecap: 'round' as const,
  }
  if (!lit) {
    return (
      <line
        {...line}
        stroke="var(--muted-foreground)"
        strokeOpacity={0.45}
        strokeWidth={0.45}
        strokeDasharray="4 5"
      />
    )
  }
  const width = thin ? 0.6 : 0.9
  return (
    <g>
      <line
        {...line}
        stroke="var(--primary)"
        strokeOpacity={0.18}
        strokeWidth={width * 3}
      />
      <line {...line} stroke="var(--primary)" strokeWidth={width} />
      {moving && (
        <line
          {...line}
          stroke="var(--primary-foreground)"
          strokeOpacity={0.9}
          strokeWidth={width * 0.6}
          strokeDasharray="12 88"
        >
          <animate
            attributeName="stroke-dashoffset"
            from="100"
            to="0"
            dur={thin ? '1.6s' : '2.2s'}
            repeatCount="indefinite"
          />
        </line>
      )}
    </g>
  )
}

const LABELS = (
  <>
    <text className="fill-primary text-[2.6px] font-semibold tracking-[0.3px] uppercase">
      <textPath href="#hub-near" startOffset="50%" textAnchor="middle">
        Disponibles
      </textPath>
    </text>
    <text className="fill-muted-foreground text-[2.6px] font-semibold tracking-[0.3px] uppercase">
      <textPath href="#hub-far" startOffset="62%" textAnchor="middle">
        Bientôt
      </textPath>
    </text>
  </>
)

/** « Disque »: a blue plate under everything, the near orbit lighter on it. */
function DiscBackdrop() {
  return (
    <>
      <defs>
        <radialGradient id="hub-plate">
          <stop offset="0" stopColor="var(--primary)" stopOpacity="0.2" />
          <stop offset="0.7" stopColor="var(--primary)" stopOpacity="0.1" />
          <stop offset="1" stopColor="var(--primary)" stopOpacity="0.16" />
        </radialGradient>
      </defs>
      <circle cx={CENTRE.x} cy={CENTRE.y} r={FAR + 5} fill="url(#hub-plate)" />
      <circle
        cx={CENTRE.x}
        cy={CENTRE.y}
        r={FAR + 5}
        fill="none"
        stroke="var(--primary)"
        strokeOpacity={0.25}
        strokeWidth={0.3}
      />
      <circle
        cx={CENTRE.x}
        cy={CENTRE.y}
        r={NEAR}
        fill="var(--background)"
        fillOpacity={0.55}
      />
      <circle
        cx={CENTRE.x}
        cy={CENTRE.y}
        r={NEAR}
        fill="none"
        stroke="var(--primary)"
        strokeOpacity={0.35}
        strokeWidth={0.35}
      />
      <circle
        cx={CENTRE.x}
        cy={CENTRE.y}
        r={FAR}
        fill="none"
        stroke="var(--primary)"
        strokeOpacity={0.3}
        strokeWidth={0.3}
        strokeDasharray="0.6 1.6"
        strokeLinecap="round"
      />
    </>
  )
}

/** « Ondes »: rings spreading from Capi, darker near it. */
function WavesBackdrop() {
  const rings = [FAR + 5, FAR - 3, NEAR + 7, NEAR, NEAR - 8, 14]
  return (
    <>
      {rings.map((r, i) => (
        <circle
          key={r}
          cx={CENTRE.x}
          cy={CENTRE.y}
          r={r}
          fill="var(--primary)"
          fillOpacity={0.045 + i * 0.012}
        />
      ))}
      <circle
        cx={CENTRE.x}
        cy={CENTRE.y}
        r={NEAR}
        fill="none"
        stroke="var(--primary)"
        strokeOpacity={0.35}
        strokeWidth={0.35}
      />
    </>
  )
}

/** « Constellation »: a field of dots fading out, a bright core. */
function StarsBackdrop() {
  return (
    <>
      <defs>
        <pattern
          id="hub-dots"
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r="0.42" fill="var(--primary)" />
        </pattern>
        <radialGradient id="hub-fade">
          <stop offset="0" stopColor="white" stopOpacity="0.9" />
          <stop offset="0.75" stopColor="white" stopOpacity="0.5" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id="hub-mask">
          <circle
            cx={CENTRE.x}
            cy={CENTRE.y}
            r={FAR + 8}
            fill="url(#hub-fade)"
          />
        </mask>
        <radialGradient id="hub-core">
          <stop offset="0" stopColor="var(--primary)" stopOpacity="0.3" />
          <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect
        x={CENTRE.x - FAR - 8}
        y={CENTRE.y - FAR - 8}
        width={(FAR + 8) * 2}
        height={(FAR + 8) * 2}
        fill="url(#hub-dots)"
        mask="url(#hub-mask)"
        opacity={0.55}
      />
      <circle cx={CENTRE.x} cy={CENTRE.y} r={NEAR + 4} fill="url(#hub-core)" />
      <circle
        cx={CENTRE.x}
        cy={CENTRE.y}
        r={NEAR}
        fill="none"
        stroke="var(--primary)"
        strokeOpacity={0.4}
        strokeWidth={0.35}
      />
    </>
  )
}

/**
 * The background that tells the drawing: Capi in the middle, the near
 * orbit (« Disponibles »), the far one (« Bientôt »).
 */
function Orbits({ backdrop }: { backdrop: HubBackdrop }) {
  return (
    <>
      <defs>
        <path
          id="hub-near"
          d={`M ${CENTRE.x - NEAR} ${CENTRE.y} a ${NEAR} ${NEAR} 0 1 1 ${NEAR * 2} 0`}
        />
        <path
          id="hub-far"
          d={`M ${CENTRE.x - FAR} ${CENTRE.y} a ${FAR} ${FAR} 0 1 1 ${FAR * 2} 0`}
        />
      </defs>
      {backdrop === 'disc' && <DiscBackdrop />}
      {backdrop === 'waves' && <WavesBackdrop />}
      {backdrop === 'stars' && <StarsBackdrop />}
      {LABELS}
    </>
  )
}

/** A device's disc: lit (connected there) or an empty outline. */
function DeviceDisc({
  icon: Icon,
  lit,
  label,
  size = 26,
}: {
  icon: LucideIcon
  lit: boolean
  label: string
  size?: number
}) {
  return (
    <span
      aria-label={`${label} : ${lit ? 'connecté' : 'pas connecté'}`}
      role="img"
      className={cn(
        'grid shrink-0 place-items-center rounded-full',
        lit
          ? 'bg-primary text-primary-foreground shadow-[0_4px_10px_-4px_var(--primary)]'
          : 'bg-card text-muted-foreground/70 border-muted-foreground/40 border border-dashed',
      )}
      style={{ width: size, height: size }}
    >
      <Icon className="size-[55%]" />
    </span>
  )
}

/** One assistant Capi connects: its logo, its name, where; a tap opens it. */
function Node({
  state,
  muted,
  now,
  onSelect,
}: {
  state: AssistantState
  muted: boolean
  now: Date
  onSelect: () => void
}) {
  const { assistant, connected } = state
  const spot = at(ANGLES[assistant.id], NEAR)
  return (
    <li
      className="absolute w-[104px] -translate-x-1/2 -translate-y-[24px]"
      style={{ left: pct(spot.x), top: pct(spot.y) }}
    >
      <button
        type="button"
        aria-label={`${assistant.name}, ${connected ? 'connecté' : 'pas connecté'}`}
        disabled={muted}
        onClick={onSelect}
        className="focus-visible:ring-ring/50 flex w-full flex-col items-center gap-1 rounded-[14px] py-0.5 outline-none focus-visible:ring-3 disabled:opacity-60"
      >
        <span className="relative">
          <AssistantLogo
            id={assistant.id}
            size="md"
            muted={muted}
            connected={connected}
          />
          {!connected && !muted && (
            <span
              aria-hidden
              className="bg-primary text-primary-foreground ring-background absolute -right-1 -bottom-1 grid size-[20px] place-items-center rounded-full ring-2"
            >
              <PlusIcon className="size-3" strokeWidth={3} />
            </span>
          )}
        </span>
        <span className="text-[15px] leading-tight font-semibold">
          {assistant.name}
        </span>
        {connected ? (
          <span className="text-muted-foreground text-[12px] leading-tight">
            {state.lastSeen ? formatAge(state.lastSeen, now) : 'Connecté'}
          </span>
        ) : (
          <span
            className={cn(
              'text-[13px] leading-tight font-semibold',
              muted ? 'text-muted-foreground' : 'text-primary',
            )}
          >
            Connecter
          </span>
        )}
      </button>
    </li>
  )
}

/** For « Fils »: a connected assistant's devices, further out on its own lines. */
function DeviceEnds({ state }: { state: AssistantState }) {
  if (!state.connected) return null
  const angle = ANGLES[state.assistant.id]
  const ends = [
    {
      key: 'mac',
      icon: LaptopIcon,
      label: 'Mac',
      lit: state.byKey,
      spot: at(angle - 20, NEAR + 11),
    },
    {
      key: 'phone',
      icon: SmartphoneIcon,
      label: 'Mobile',
      lit: state.byConnector,
      spot: at(angle + 20, NEAR + 11),
    },
  ]
  return (
    <>
      {ends.map(({ key, icon, label, lit, spot }) => (
        <span
          key={key}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: pct(spot.x), top: pct(spot.y) }}
        >
          <DeviceDisc icon={icon} lit={lit} label={label} size={28} />
        </span>
      ))}
    </>
  )
}

/** A greyed assistant of the far orbit, not connectable yet. */
function Upcoming({
  id,
  name,
  angle,
}: {
  id: UpcomingId
  name: string
  angle: number
}) {
  const spot = at(angle, FAR)
  return (
    <li
      aria-label={`${name}, bientôt`}
      className="absolute flex w-[80px] -translate-x-1/2 -translate-y-[18px] flex-col items-center gap-0.5"
      style={{ left: pct(spot.x), top: pct(spot.y) }}
    >
      <AssistantLogo
        id={id}
        size="sm"
        muted
        className="size-[36px] rounded-[11px] [&>svg]:size-[20px]"
      />
      <span className="text-muted-foreground text-[12px] font-medium">
        {name}
      </span>
    </li>
  )
}

/**
 * « Réseau » (the owner's choice, 2026-12-19): no card, a drawing that
 * tells itself. Capi in the middle on a soft glow; the assistants it
 * connects on the near orbit, each on a line to Capi, full with dots
 * flowing when connected, dotted when not; the well-known ones to come
 * (Mistral, Grok, DeepSeek) greyed on the far, dotted orbit. A tap on an
 * assistant opens its sheet.
 */
export function AssistantsHub({
  states,
  isMuted,
  backdrop = 'disc',
  onSelect,
}: {
  states: readonly AssistantState[]
  isMuted: (id: AssistantId) => boolean
  backdrop?: HubBackdrop
  onSelect: (id: AssistantId) => void
}) {
  const now = new Date()
  const moving = !useReducedMotion()
  return (
    <div className="py-5">
      <div className="relative mx-auto aspect-square w-full max-w-[420px]">
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          className="absolute inset-0 size-full overflow-visible"
        >
          <Orbits backdrop={backdrop} />
          {states.map((state) => (
            <Strand
              key={state.assistant.id}
              from={CENTRE}
              to={at(ANGLES[state.assistant.id], NEAR)}
              lit={state.connected}
              moving={moving}
            />
          ))}
          {states
            .filter((state) => state.connected)
            .flatMap((state) => {
              const angle = ANGLES[state.assistant.id]
              const from = at(angle, NEAR)
              return [
                <Strand
                  key={`${state.assistant.id}-mac`}
                  from={from}
                  to={at(angle - 20, NEAR + 11)}
                  lit={state.byKey}
                  moving={moving}
                  thin
                />,
                <Strand
                  key={`${state.assistant.id}-phone`}
                  from={from}
                  to={at(angle + 20, NEAR + 11)}
                  lit={state.byConnector}
                  moving={moving}
                  thin
                />,
              ]
            })}
        </svg>
        <span
          aria-hidden
          className="absolute grid size-[64px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[20px] bg-white shadow-[0_12px_28px_-12px_var(--primary)] ring-1 ring-black/5"
          style={{ left: pct(CENTRE.x), top: pct(CENTRE.y) }}
        >
          <img src="/brand/capi-mark.svg" alt="" className="size-[40px]" />
        </span>
        {states.map((state) => (
          <DeviceEnds key={state.assistant.id} state={state} />
        ))}
        <ul aria-label="Bientôt">
          {UPCOMING.map((one) => (
            <Upcoming key={one.id} {...one} />
          ))}
        </ul>
        <ul aria-label="Assistants">
          {states.map((state) => (
            <Node
              key={state.assistant.id}
              state={state}
              muted={isMuted(state.assistant.id)}
              now={now}
              onSelect={() => onSelect(state.assistant.id)}
            />
          ))}
        </ul>
      </div>
    </div>
  )
}
