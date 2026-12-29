import { timeOf, weekMinutes } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import { Avatar } from './bead'
import { ChartBlock } from './ChartBlock'
import { length } from './days'
import { StepRows } from './StepRows'

const daysThisWeek = (t: Tester) =>
  t.minutes.slice(-7).filter((n) => n > 0).length

/** The week's time, a line a person, the longest first. */
export function TimeRows({ people }: { people: readonly Tester[] }) {
  const { mean, most } = timeOf(people)
  const came = people
    .filter((t) => weekMinutes(t) > 0)
    .sort((a, b) => weekMinutes(b) - weekMinutes(a))
  return (
    <ChartBlock
      label="Temps moyen par testeur, cette semaine"
      figure={length(mean)}
    >
      {came.length > 0 && (
        <StepRows
          lines={came.map((t) => {
            const time = length(weekMinutes(t))
            return {
              key: t.id,
              label: `${t.name}, ${time}`,
              lead: <Avatar tester={t} size="lg" />,
              name: t.name,
              part: weekMinutes(t) / most,
              figure: time,
              said: {
                title: t.name,
                rows: [
                  { name: 'Cette semaine', value: time },
                  { name: 'Jours venus', value: `${daysThisWeek(t)} sur 7` },
                ],
              },
            }
          })}
        />
      )}
    </ChartBlock>
  )
}
