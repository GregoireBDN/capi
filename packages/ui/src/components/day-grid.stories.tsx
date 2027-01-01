import * as React from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'

import { DayGrid } from './day-grid'

const meta = {
  title: 'Forms/DayGrid',
  component: DayGrid,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The one calendar where a day is chosen (#1655, « Chiffres seuls »): plain figures, a blue disc for the chosen day alone, today in blue over a dot, pale days out of reach. The month’s name opens the twelve months, where ‹ › turn the years. Used by `DateField` and by every panel that shows a calendar.',
      },
    },
  },
  args: {
    value: '2026-12-12',
    today: '2026-12-16',
    max: '2026-12-16',
    onPick: () => {},
  },
  render: function Render(args) {
    const [value, setValue] = React.useState(args.value)
    return (
      <div className="w-[346px] rounded-card card-surface p-2.5">
        <DayGrid {...args} value={value} onPick={setValue} />
      </div>
    )
  },
} satisfies Meta<typeof DayGrid>

export default meta
type Story = StoryObj<typeof meta>

export const NeverInTheFuture: Story = {
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement)
    await step('Turns to another year through its months', async () => {
      await userEvent.click(
        canvas.getByRole('button', { name: /changer de mois/ }),
      )
      await userEvent.click(
        canvas.getByRole('button', { name: 'Année précédente' }),
      )
      await userEvent.click(canvas.getByRole('button', { name: 'Mars 2025' }))
      await expect(
        canvas.getByRole('button', { name: /samedi 15 mars 2025/ }),
      ).toBeVisible()
    })
  },
}

export const DaysAhead: Story = {
  args: { value: '2027-01-08', min: '2026-12-16', max: undefined },
}

export const NoDayYet: Story = { args: { value: '', max: undefined } }
