import {
  ANNOUNCEMENT_LENGTHS,
  ANNOUNCEMENT_MAX_DAYS,
  ANNOUNCEMENT_REPEATS,
} from '@capi/shared/announcements'
import { addDays } from '@capi/shared/days'
import { keysOf } from '@capi/shared/usage'
import { useState } from 'react'
import { Panel } from '../pages/parts'
import { DaysAhead } from './DaysAhead'
import { endOf, lengthName, startName, startOf } from './draft'
import type { Draft } from './draft'
import { Pills } from './Pills'

const NOW = 'now'
const A_DAY = 'day'

/** « Quand ? »: from when, for how long, once or every day. */
export function WhenStep({
  draft,
  today,
  onSet,
}: {
  draft: Draft
  today: string
  onSet: (change: Partial<Draft>) => void
}) {
  /** Which end is being chosen on the calendar; kept while it closes. */
  const [end, setEnd] = useState<'first' | 'last'>('first')
  const [open, setOpen] = useState(false)
  const choose = (which: 'first' | 'last') => {
    setEnd(which)
    setOpen(true)
  }
  const { startsOn, length, repeat } = draft
  const dated = typeof length === 'string'
  const start = startOf(draft, today)
  const first = end === 'first'
  return (
    <div className="space-y-4">
      <Pills
        name="À partir de"
        pills={[
          { id: NOW, label: 'Maintenant' },
          {
            id: A_DAY,
            label: startsOn ? startName(draft, today) : 'Un autre jour',
          },
        ]}
        value={startsOn ? A_DAY : NOW}
        onPick={(id) =>
          id === NOW ? onSet({ startsOn: null }) : choose('first')
        }
      />
      <Pills
        name="Pendant"
        pills={[
          ...ANNOUNCEMENT_LENGTHS.map(({ days, name }) => ({
            id: String(days),
            label: name,
          })),
          { id: A_DAY, label: dated ? lengthName(draft, today) : 'Une date' },
        ]}
        value={dated ? A_DAY : String(length)}
        onPick={(id) =>
          id === A_DAY ? choose('last') : onSet({ length: Number(id) })
        }
      />
      <Pills
        name="Chacun le voit"
        pills={keysOf(ANNOUNCEMENT_REPEATS).map((id) => ({
          id,
          label: ANNOUNCEMENT_REPEATS[id],
        }))}
        value={repeat}
        onPick={(id) => onSet({ repeat: id })}
      />
      <Panel
        open={open}
        onClose={() => setOpen(false)}
        title={first ? 'À partir de' : 'Jusqu’au'}
      >
        <DaysAhead
          key={end}
          value={first ? start : endOf(draft, today)}
          from={first ? today : start}
          to={addDays(first ? today : start, ANNOUNCEMENT_MAX_DAYS - 1)}
          onPick={(day) => {
            onSet(
              first
                ? { startsOn: day === today ? null : day }
                : { length: day },
            )
            setOpen(false)
          }}
        />
      </Panel>
    </div>
  )
}
