import * as React from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within } from 'storybook/test'

import { TimeWheel } from './time-wheel'

const meta = {
  title: 'Forms/TimeWheel',
  component: TimeWheel,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'A time in 24 h chosen with the thumb (#908, « A · Molette »): an hours wheel and a minutes wheel, scroll-snapped, the chosen row in a `track-surface` hollow. Each wheel is a `spinbutton` (↑ ↓, Page ↑ ↓, Home, End). Use it instead of `<input type="time">`, which shows AM/PM on an English phone.',
      },
    },
  },
  args: { value: 21 * 60, onChange: fn(), step: 5 },
  render: function Render(args) {
    const [value, setValue] = React.useState(args.value)
    return (
      <div className="max-w-sm">
        <TimeWheel
          {...args}
          value={value}
          onChange={(minute) => {
            setValue(minute)
            args.onChange(minute)
          }}
        />
      </div>
    )
  },
} satisfies Meta<typeof TimeWheel>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const hours = canvas.getByRole('spinbutton', { name: 'Heures' })
    await expect(hours).toHaveAttribute('aria-valuenow', '21')
    hours.focus()
    await userEvent.keyboard('{ArrowDown}')
    await expect(args.onChange).toHaveBeenCalledWith(22 * 60)
    const minutes = canvas.getByRole('spinbutton', { name: 'Minutes' })
    minutes.focus()
    await userEvent.keyboard('{ArrowDown}')
    await expect(args.onChange).toHaveBeenLastCalledWith(22 * 60 + 5)
  },
}

/** A time saved off the step (21 h 07) stays shown among the steps. */
export const OffStep: Story = { args: { value: 21 * 60 + 7 } }

export const Disabled: Story = { args: { disabled: true } }
