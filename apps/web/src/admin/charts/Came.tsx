import { baseOf, weekMinutes } from '@capi/shared/usage-reading'
import type { Reading, Tester } from '@capi/shared/usage-reading'
import { archParts } from './arch-parts'
import { delay } from './bead'
import { useBubble } from './bubble'
import { ChartBlock } from './ChartBlock'
import { length } from './days'
import { Of } from './verdict'

const PALE = 'color-mix(in oklab, var(--primary) 15%, var(--card))'
/** The first part keeps this much of the blue, the last one all of it. */
const PALEST = 55
/** The whole arch is lit in this long, whatever the number of people. */
const ENTRANCE_MS = 500

/**
 * Who came this week (#1683): a gauge with a part for each tester, « 6/10 »
 * filling it (the owner, 2026-12-29: « le chiffre tout seul, ça fait un peu
 * ridicule »). It holds from 3 to 50 people. The person is in the bubble,
 * how to take the figure is in the panel a tap opens.
 */
export function Came({
  reading,
  onOpen,
}: {
  reading: Reading
  onOpen: () => void
}) {
  const { box, over, bubble, on } = useBubble()
  const base = baseOf(reading)
  const came = reading.yes.length
  const people = [...reading.yes, ...reading.no, ...reading.recent]
  const parts = archParts(base)
  return (
    <ChartBlock title="Venus cette semaine">
      <div ref={box} className="relative mx-auto max-w-[22rem] pt-2">
        <button
          type="button"
          aria-label={`${came} sur ${base} ${reading.did}`}
          onClick={onOpen}
          className="focus-visible:ring-ring/50 rounded-card @container relative block w-full outline-none focus-visible:ring-[3px]"
        >
          <svg
            aria-hidden
            viewBox="0 0 200 100"
            className="block w-full overflow-visible"
            style={{
              filter:
                'drop-shadow(0 0.6rem 1.4rem color-mix(in oklab, var(--primary) 34%, transparent))',
            }}
          >
            {people.map((tester, i) => (
              <path
                key={tester.id}
                d={parts[i]}
                // The gap between two parts is felt too: no bubble that blinks.
                stroke="transparent"
                strokeWidth={2}
                pointerEvents="all"
                className="fade-in transition-opacity duration-150"
                style={{
                  ...delay((i / base) * ENTRANCE_MS),
                  fill: i < came ? shade(i, came) : PALE,
                  opacity: on && on !== tester.id ? 0.55 : 1,
                }}
                {...over(tester.id, sayOf(tester))}
              />
            ))}
          </svg>
          <span
            aria-hidden
            className="font-figure pointer-events-none absolute inset-x-0 bottom-0 translate-y-[0.14em] leading-none"
            style={{ fontSize: figureSize(came, base) }}
          >
            <Of n={came} of={base} />
          </span>
        </button>
        {bubble}
      </div>
    </ChartBlock>
  )
}

const sayOf = (tester: Tester) => {
  const minutes = weekMinutes(tester)
  return {
    title: tester.name,
    rows: [
      minutes > 0
        ? { name: 'Cette semaine', value: length(minutes) }
        : { name: 'Pas cette semaine' },
    ],
  }
}

/** One blue, deeper from one part to the next. */
function shade(position: number, count: number) {
  const along = count > 1 ? position / (count - 1) : 1
  const share = Math.round(PALEST + (100 - PALEST) * along)
  return `color-mix(in oklab, var(--primary) ${share}%, white)`
}

/** As big as the inside of the arch lets it be: « 6/10 », « 31/50 ». */
const figureSize = (n: number, of: number) =>
  `${`${n}${of}`.length > 3 ? 24 : 27}cqi`
