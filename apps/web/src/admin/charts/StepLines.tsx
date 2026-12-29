import { cn } from '@capi/ui'
import { USAGE_BLOCKS } from '@capi/shared/usage'
import type { Reading, Tester } from '@capi/shared/usage-reading'
import { useId } from 'react'
import { Bead, colorOf } from './bead'
import { labelOf, useBubble } from './bubble'
import type { Said } from './bubble'
import { ChartBlock, Legend } from './ChartBlock'
import { END_ORDER, ENDS, layLines, reached } from './step-lines'
import type { End, Line } from './step-lines'
import { useWidth } from './use-width'
import { STUCK } from './paint'

const HEADS = [
  'Invités',
  'Inscrits',
  'Chiffres ajoutés',
  'De retour',
  'Fidèles',
]

/** One person at a step, as their rows and bubbles say it. */
export const AT_STEP = [
  'Invitation envoyée',
  'Compte créé',
  'Chiffres ajoutés',
  'De retour',
  'Fidèle',
] as const

interface StepsProps {
  people: readonly Tester[]
  steps: readonly Reading[]
  onOpen: (step: Reading) => void
}

const sayOf = ({ tester: t, end }: Line): Said => ({
  title: t.name,
  rows: [
    t.stop
      ? { name: USAGE_BLOCKS[t.stop.block], color: STUCK }
      : {
          name: end === 'refused' ? ENDS.refused.name : AT_STEP[t.step],
          color: colorOf(t),
        },
  ],
})

/** « Où ils en sont » (#1683): how far each person got, one line each. */
export function StepLines({ people, steps, onOpen }: StepsProps) {
  const [ref, width] = useWidth(326)
  const { box, over, bubble, on } = useBubble()
  const drawn = layLines(people, steps, width)
  const { lines, height, bead, wide } = drawn
  const ends = END_ORDER.filter((end) => lines.some((line) => line.end === end))
  return (
    <ChartBlock
      title="Où ils en sont"
      legend={<Legend items={ends.map((end) => ENDS[end])} />}
    >
      <Heads people={people} steps={steps} onOpen={onOpen} />
      <div className="card-surface rounded-card overflow-hidden">
        <div ref={ref}>
          <div ref={box} className="relative touch-pan-y" style={{ height }}>
            <Drawing width={width} drawn={drawn} over={over} on={on} />
            <ul>
              {lines.map((line) => (
                <li
                  key={line.tester.id}
                  {...over(line.tester.id, sayOf(line))}
                  aria-label={labelOf(sayOf(line))}
                  className={cn(
                    'absolute flex -translate-y-1/2 items-center gap-1.5 transition-opacity',
                    on !== null && on !== line.tester.id && 'opacity-20',
                  )}
                  style={{ left: line.tip[0] - bead / 2, top: line.tip[1] }}
                >
                  <Bead
                    tester={line.tester}
                    off={line.tester.step === 0}
                    size={bead}
                    ring
                    ringColor={line.end === 'stuck' ? STUCK : 'var(--card)'}
                  />
                  {wide && (
                    <span className="bg-card/80 max-w-28 truncate rounded-full px-1 text-xs font-medium">
                      {line.tester.name}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {bubble}
          </div>
        </div>
      </div>
    </ChartBlock>
  )
}

/** The figures stand on the page, each over its place in the drawing. */
function Heads({ people, steps, onOpen }: StepsProps) {
  return (
    <div className="mb-3 grid grid-cols-5">
      {HEADS.map((name, k) => (
        <button
          key={name}
          type="button"
          disabled={k === 0}
          onClick={() => onOpen(steps[k - 1])}
          className="focus-visible:ring-ring/50 rounded-control not-disabled:hover:bg-glass-fill flex min-h-11 flex-col items-center justify-start pt-1 pb-1 text-center outline-none focus-visible:ring-[3px]"
        >
          <b className="font-figure block text-[34px] md:text-[40px]">
            {reached(people, k)}
          </b>
          <span className="text-muted-foreground block text-[0.65rem] leading-tight font-medium text-balance max-[370px]:text-[0.57rem] md:text-xs">
            {name}
          </span>
        </button>
      ))}
    </div>
  )
}

function Drawing({
  width,
  drawn: { lines, at, gap, height, thick, grab },
  over,
  on,
}: {
  width: number
  drawn: ReturnType<typeof layLines>
  over: ReturnType<typeof useBubble>['over']
  on: string | null
}) {
  const id = useId()
  return (
    <svg width={width} height={height} aria-hidden className="block">
      <defs>
        {at.flatMap((x, step) =>
          END_ORDER.map((end) => (
            <Fade
              key={`${end}${step}`}
              id={`${id}${end}${step}`}
              end={end}
              step={step}
              to={end === 'on' ? width : x + gap * 0.12}
            />
          )),
        )}
      </defs>
      {at.map((x) => (
        <line
          key={x}
          x1={x}
          x2={x}
          y1={0}
          y2={height}
          stroke="var(--muted-foreground)"
          strokeOpacity={0.35}
          strokeDasharray="2 5"
          strokeLinecap="round"
        />
      ))}
      {lines.map((line) => (
        <g
          key={line.tester.id}
          fill="none"
          strokeLinecap="round"
          className={cn(
            'transition-opacity',
            on !== null && on !== line.tester.id && 'opacity-20',
          )}
        >
          <path
            d={line.path}
            stroke={`url(#${id}${line.end}${line.tester.step})`}
            strokeWidth={thick}
            className="wipe-in"
          />
          <path
            {...over(line.tester.id, sayOf(line))}
            d={line.path}
            stroke="transparent"
            strokeWidth={grab}
          />
        </g>
      ))}
    </svg>
  )
}

const blue = (share: number) =>
  `color-mix(in oklab, var(--primary) ${share}%, var(--card))`

/** Pale at the start, deeper with each step, then the colour of its end. */
function Fade({
  id,
  end,
  step,
  to,
}: {
  id: string
  end: End
  step: number
  to: number
}) {
  const { color } = ENDS[end]
  return (
    <linearGradient
      id={id}
      gradientUnits="userSpaceOnUse"
      x1={0}
      x2={to}
      y1={0}
      y2={0}
    >
      <stop offset="0" stopColor={blue(22)} />
      {end !== 'on' && (
        <stop
          offset={step === 0 ? 0.4 : 0.64}
          stopColor={blue(30 + step * 14)}
        />
      )}
      {/* Orange over blue turns brown: it goes through a pale one. */}
      {end === 'stuck' && (
        <stop
          offset="0.84"
          stopColor={`color-mix(in oklab, ${color} 48%, var(--card))`}
        />
      )}
      <stop offset="1" stopColor={color} />
    </linearGradient>
  )
}
