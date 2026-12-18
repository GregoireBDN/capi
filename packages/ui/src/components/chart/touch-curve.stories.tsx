import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fireEvent, waitFor } from 'storybook/test'

import { netWorth2026 } from './chart.fixtures'
import { DARK, MOBILE } from './chart.story-utils'
import { formatMonthLong, formatWholeEuros } from './format'
import { TouchCurve } from './touch-curve'

const meta = {
  title: 'Charts/TouchCurve',
  component: TouchCurve,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'The phone form of `AreaChart` and `LineChart` (#1091): no scale, no legend, no data table on screen. Touched, dragged or moved with the arrow keys, its head shows the touched point; let go, the latest. With `onSelectIndex`, the page shows the touched point instead (Patrimoine).',
      },
    },
  },
  args: {
    data: netWorth2026,
    index: 'month',
    indexScale: 'time',
    config: {
      netWorth: { label: 'Patrimoine net', color: 'var(--chart-savings)' },
    },
    valueFormatter: formatWholeEuros,
    indexFormatter: formatMonthLong,
    label: 'Patrimoine net en fin de mois',
  },
  render: (args) => (
    <div className="w-80 p-4">
      <TouchCurve {...args} />
    </div>
  ),
} satisfies Meta<typeof TouchCurve>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvas }) => {
    const curve = canvas.getByRole('slider', {
      name: 'Patrimoine net en fin de mois',
    })
    await expect(curve).toHaveAttribute('aria-valuenow', '11')
    fireEvent.keyDown(curve, { key: 'ArrowLeft' })
    await waitFor(() => expect(curve).toHaveAttribute('aria-valuenow', '10'))
  },
}

/** Two series: the second one's figure under the first. */
export const TwoSeries: Story = {
  args: {
    config: {
      netWorth: { label: 'Valeur', color: 'var(--chart-1)' },
      investments: { label: 'Investi', color: 'var(--chart-2)' },
    },
  },
}

export const Dark: Story = { globals: DARK }

export const Mobile: Story = { globals: MOBILE }
