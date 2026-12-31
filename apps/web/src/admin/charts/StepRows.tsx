import { cn } from '@capi/ui'
import type { ReactNode } from 'react'
import { useBubble } from './bubble'
import type { Said } from './bubble'
import { PALE_FILL } from './paint'
import type { Step } from './steps'

/** Past this many boxes they are thinner and closer. */
const MANY_STEPS = 20
/** Past this many lines they are closer, or 50 people never end. */
const MANY_LINES = 12

export interface StepLine {
  key: string
  /** The whole line in words, for a screen reader. */
  label: string
  /** An icon or a face. */
  lead: ReactNode
  name: string
  /** A few words under the name. */
  note?: ReactNode
  /** None when there is nothing to count. */
  steps?: readonly Step[]
  /** 0 to 1, a full bar in place of the boxes: time is measured, not counted. */
  part?: number
  /** Who, before the figure; only where a computer has the room. */
  faces?: ReactNode
  figure?: ReactNode
  /** The bubble at the pointer. */
  said?: Said
  onOpen?: () => void
}

/**
 * The one list of the admin (#1683): a line each, the boxes that fill up,
 * the figure at the end. Pages, gestures, time, testers and blockages all
 * use it (the owner, 2026-12-29: « avec les petits steps, c'est top »,
 * « uniformiser tout ça »). Two lines on a phone.
 */
export function StepRows({
  lines,
  label,
}: {
  lines: readonly StepLine[]
  label?: string
}) {
  const { box, over, bubble, on } = useBubble()
  const close = lines.length > MANY_LINES
  return (
    <div ref={box} className="@container relative">
      <ul aria-label={label} className="card-surface rounded-card p-1">
        {lines.map((line) => (
          <li
            key={line.key}
            {...(line.said && over(line.key, line.said))}
            className={cn(
              'transition-opacity',
              on !== null && on !== line.key && 'opacity-55',
            )}
          >
            <Line line={line} close={close} />
          </li>
        ))}
      </ul>
      {bubble}
    </div>
  )
}

/** « 1 case = 1 testeur », beside a list's title; no room on a small phone. */
export function BoxWorth({ children }: { children: ReactNode }) {
  return (
    <span className="text-muted-foreground shrink-0 text-xs whitespace-nowrap max-[370px]:hidden">
      1 case = {children}
    </span>
  )
}

function Line({ line, close }: { line: StepLine; close: boolean }) {
  const look = cn(
    'grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-2.5 text-left',
    line.faces
      ? '@min-[600px]:grid-cols-[auto_11rem_minmax(0,1fr)_7rem_4.4rem]'
      : line.steps || line.part !== undefined
        ? '@min-[600px]:grid-cols-[auto_11rem_minmax(0,1fr)_4.4rem]'
        : // Nothing counted: the name has the line.
          '@min-[600px]:grid-cols-[auto_minmax(0,1fr)_auto]',
    '@min-[600px]:gap-x-4',
    close ? 'py-1.5' : 'py-3',
  )
  if (!line.onOpen)
    return (
      <div className={look}>
        <Cells line={line} />
      </div>
    )
  return (
    <button
      type="button"
      aria-label={line.label}
      onClick={line.onOpen}
      className={cn(
        look,
        'rounded-control hover:bg-muted/60 focus-visible:ring-ring/50 min-h-11 transition-colors outline-none focus-visible:ring-[3px]',
      )}
    >
      <Cells line={line} />
    </button>
  )
}

function Cells({ line }: { line: StepLine }) {
  return (
    <>
      <span className="flex">{line.lead}</span>
      <span className="min-w-0">
        <span className="block leading-tight font-medium @max-[300px]:text-sm">
          {line.name}
        </span>
        {line.note}
      </span>
      {line.steps && <Boxes steps={line.steps} />}
      {line.part !== undefined && <TimeBar part={line.part} />}
      {line.faces && (
        <span className="flex justify-end @max-[600px]:hidden">
          {line.faces}
        </span>
      )}
      {line.figure && (
        <span className="font-figure text-right text-[1.4rem] leading-none whitespace-nowrap @max-[600px]:col-start-3 @max-[600px]:row-start-1">
          {line.figure}
        </span>
      )}
    </>
  )
}

function Boxes({ steps }: { steps: readonly Step[] }) {
  const many = steps.length > MANY_STEPS
  return (
    <span
      aria-hidden
      className={cn(
        'flex h-3.5 @max-[600px]:col-span-2 @max-[600px]:col-start-2',
        many ? 'gap-0.5' : 'gap-1',
      )}
    >
      {steps.map(({ color }, i) => (
        <i
          key={i}
          className={cn(
            'min-w-0 flex-1',
            many ? 'rounded-[2px]' : 'rounded-[5px]',
            !color && PALE_FILL,
          )}
          style={color ? { background: color } : undefined}
        />
      ))}
    </span>
  )
}

/** A short time keeps a round dot. */
function TimeBar({ part }: { part: number }) {
  return (
    <span
      aria-hidden
      className="flex h-3.5 @max-[600px]:col-span-2 @max-[600px]:col-start-2"
    >
      <i
        className="bg-primary min-w-3.5 rounded-full"
        style={{ width: `${part * 100}%` }}
      />
    </span>
  )
}
