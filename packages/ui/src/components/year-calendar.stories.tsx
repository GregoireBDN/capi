import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'

import { YearCalendar, type YearCalendarMonth } from './year-calendar'

const MONTHS = Array.from(
  { length: 12 },
  (_, index) => `2026-${String(index + 1).padStart(2, '0')}`,
)
const euros = (value: number) => `${value.toLocaleString('fr-FR')} €`

const KEPT = [
  576, 427, 664, 890, 77, 755, 921, 333, 1010, 1486, 147, -211,
] as const

const kept: YearCalendarMonth[] = MONTHS.map((month, index) => ({
  month,
  label: `${month} : ${KEPT[index]} €`,
  amount: `${KEPT[index] < 0 ? '−' : '+'}${euros(Math.abs(KEPT[index]))}`,
  current: index === 11,
  ring: [
    {
      value: Math.abs(KEPT[index]),
      color: KEPT[index] < 0 ? 'var(--chart-expense)' : 'var(--chart-savings)',
    },
  ],
}))

const meta = {
  title: 'Data display/YearCalendar',
  component: YearCalendar,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'The one way to show a year as a calendar (#1272, « A · Anneaux »): twelve round months, four a row. A ring for how much, a figure under it, a sign for a state, the chosen month solid blue, an empty month its name alone.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="max-w-[350px]">
        <Story />
      </div>
    ),
  ],
  args: { label: 'Économisé par mois', months: kept, ringTotal: 1486 },
} satisfies Meta<typeof YearCalendar>

export default meta
type Story = StoryObj<typeof meta>

export const Amounts: Story = {}

function Choice() {
  const [chosen, setChosen] = useState('2026-03')
  const due: Record<string, number> = {
    '2026-03': 84,
    '2026-06': 84,
    '2026-11': 420,
  }
  return (
    <YearCalendar
      label="À payer par mois"
      ringTotal={420}
      months={MONTHS.map((month) => {
        const cost = due[month]
        return {
          month,
          label: `${month} : ${cost ? euros(cost) : 'rien'}`,
          amount: cost ? euros(cost) : undefined,
          ring: cost
            ? [{ value: cost, color: 'var(--chart-expense)' }]
            : undefined,
          empty: !cost,
          disabled: !cost,
          selected: chosen === month,
          onSelect: () => setChosen(month),
        }
      })}
    />
  )
}

/** One month chosen, the months with nothing due faint and off. */
export const Chosen: Story = { render: () => <Choice /> }

/** Parts on the ring and a sign for each state. */
export const Marks: Story = {
  args: {
    label: 'Fiches de paie',
    ringTotal: 100,
    months: MONTHS.map((month, index) => ({
      month,
      label: month,
      onSelect: () => {},
      ...(index < 11
        ? {
            amount: '2 985 €',
            mark:
              index === 7
                ? ('warning' as const)
                : index === 10
                  ? ('waiting' as const)
                  : ('done' as const),
            ring: [
              { value: 74, color: 'var(--chart-income)' },
              { value: 16, color: 'var(--chart-savings)' },
              { value: 5, color: 'var(--chart-expense)' },
            ],
          }
        : { mark: 'add' as const }),
    })),
  },
}

/** Names only: the month picker, the months to come off. */
export const Plain: Story = {
  args: {
    label: 'Mois de 2026',
    months: MONTHS.map((month, index) => ({
      month,
      label: month,
      empty: index > 9,
      disabled: index > 9,
      current: index === 9,
      selected: index === 8,
      onSelect: () => {},
    })),
  },
}
