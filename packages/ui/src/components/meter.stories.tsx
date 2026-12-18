import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'

import { Meter, meterTone } from './meter'

const meta = {
  title: 'Charts/Meter',
  component: Meter,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The one bar of direction E (#1102): a value against its max in one colour, what is to come hatched, an optional landmark (`mark`, the 80 % of a budget). A budget keeps its colour until it is over, then `meterTone` gives the deep amber: never amber at 80 %. `variant="backdrop"` fills a whole row behind its content.',
      },
    },
  },
  args: { value: 32000, max: 45000, label: 'Courses' },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Meter>

export default meta
type Story = StoryObj<typeof meta>

/* Synthetic data only. */

export const Default: Story = {
  play: async ({ canvas }) => {
    const meter = canvas.getByRole('meter', { name: 'Courses' })
    await expect(meter).toHaveAttribute('aria-valuenow', '32000')
  },
}

/** Under, near (no amber), over: the colour turns only once over. */
export const Budget: Story = {
  render: () => (
    <div className="grid gap-4">
      {[
        [20000, 45000],
        [40000, 45000],
        [52000, 45000],
      ].map(([spent, target]) => (
        <Meter
          key={spent}
          value={spent}
          max={target}
          mark={0.8}
          size="md"
          tone={meterTone(spent, target)}
          label={`Dépensé ${spent / 100} € sur ${target / 100} €`}
        />
      ))}
    </div>
  ),
  play: async ({ canvas }) => {
    const meters = canvas.getAllByRole('meter')
    await expect(meters).toHaveLength(3)
    // Past the max, screen readers hear the max, never more.
    await expect(meters[2]).toHaveAttribute('aria-valuenow', '45000')
  },
}

export const Coming: Story = {
  args: { value: 1800, max: 5000, coming: 1500, size: 'md' },
}

export const Colours: Story = {
  render: () => (
    <div className="grid gap-3">
      <Meter value={0.7} max={1} color="var(--chart-3)" />
      <Meter value={0.4} max={1} tone="good" track="tint" />
      <Meter value={0.55} max={1} tone="ink" size="xs" />
      <Meter
        value={0.9}
        max={1}
        color="var(--chart-5)"
        track="glass"
        size="lg"
      />
      <Meter value={0} max={1} minFill="0.375rem" />
    </div>
  ),
}

export const Backdrop: Story = {
  render: () => (
    <div className="grid gap-2">
      {[0.62, 0.05, 1].map((share, index) => (
        <div
          key={share}
          className="card-surface relative isolate flex min-h-11 items-center gap-2 rounded-2xl px-3 py-3 text-sm"
        >
          <Meter
            variant="backdrop"
            value={share}
            max={1}
            color={index === 2 ? 'var(--chart-over)' : 'var(--chart-2)'}
            label={`Restaurants ${Math.round(share * 100)} %`}
          />
          <span className="relative flex-1 font-semibold">Restaurants</span>
          <span className="relative font-bold tabular-nums">
            {Math.round(share * 100)} %
          </span>
        </div>
      ))}
    </div>
  ),
}

/**
 * A backdrop with its 80 % landmark: the fill is what is left, so the tick
 * stands where 20 % is left (Budgets suivis, #1090).
 */
export const BackdropMark: Story = {
  render: () => (
    <div className="space-y-2">
      {[0.7, 0.25, 0.1].map((left) => (
        <div
          key={left}
          className="card-surface relative isolate flex min-h-11 items-center gap-2 rounded-2xl px-3 py-3 text-sm"
        >
          <Meter
            variant="backdrop"
            value={left}
            max={1}
            mark={0.2}
            color="var(--chart-2)"
            label={`Restaurants, reste ${Math.round(left * 100)} %`}
          />
          <span className="relative flex-1 font-semibold">Restaurants</span>
          <span className="relative tabular-nums">
            <span className="text-muted-foreground text-xs">reste </span>
            <b>{Math.round(left * 100)} %</b>
          </span>
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const marks = canvasElement.querySelectorAll('[data-slot="meter-mark"]')
    await expect(marks).toHaveLength(3)
  },
}
