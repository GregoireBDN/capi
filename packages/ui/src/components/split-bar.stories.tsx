import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'

import { Amount } from './amount'
import { Legend } from './legend'
import { SplitBar } from './split-bar'

const meta = {
  title: 'Charts/SplitBar',
  component: SplitBar,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'One bar cut into parts (#1102): a wallet by asset, a payslip, who paid what. Each part grows by its value; `total` leaves the rest empty; `marks` draws a target or a pace. Always beside its `Legend`.',
      },
    },
  },
  args: {
    parts: [
      { key: 'btc', value: 6000, color: 'var(--chart-1)' },
      { key: 'eth', value: 3000, color: 'var(--chart-2)' },
      { key: 'sol', value: 1000, color: 'var(--chart-3)' },
    ],
    label: 'Bitcoin 60 %, Ether 30 %, Solana 10 %',
  },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SplitBar>

export default meta
type Story = StoryObj<typeof meta>

/* Synthetic data only. */

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('img', { name: /Bitcoin 60 %/ }),
    ).toBeInTheDocument()
  },
}

export const WithLegend: Story = {
  render: (args) => (
    <div className="grid gap-2">
      <SplitBar {...args} size="lg" />
      <Legend
        aria-hidden
        items={[
          { label: 'Bitcoin', color: 'var(--chart-1)', amount: '60 %' },
          { label: 'Ether', color: 'var(--chart-2)', amount: '30 %' },
          { label: 'Solana', color: 'var(--chart-3)', amount: '10 %' },
        ]}
      />
    </div>
  ),
}

/** Two people against a target: the target marked once passed, the pace in ink. */
export const AgainstATarget: Story = {
  args: {
    gap: false,
    total: 30000,
    parts: [
      { key: 'me', value: 16000, color: 'var(--chart-1)' },
      { key: 'partner', value: 17000, color: 'var(--chart-7)' },
    ],
    marks: [
      { key: 'target', value: 30000, color: 'var(--chart-over)' },
      { key: 'pace', value: 18000 },
    ],
    className: 'h-2.5',
  },
}

export const HatchedAndPale: Story = {
  args: {
    total: 100000,
    parts: [
      { key: 'paid', value: 42000, color: 'var(--chart-4)' },
      { key: 'held', value: 20000, color: 'var(--chart-4)', fill: 'pale' },
      {
        key: 'free',
        value: 15000,
        color: 'var(--muted-foreground)',
        fill: 'hatch',
      },
    ],
  },
}

export const Payslip: Story = {
  render: () => (
    <div className="grid gap-2">
      <SplitBar
        gap={false}
        total={320000}
        className="h-2.5"
        parts={[
          { key: 'net', value: 210000, color: 'var(--chart-income)' },
          { key: 'contrib', value: 62000, color: 'var(--chart-7)' },
          { key: 'resto', value: 12000, color: 'var(--chart-5)' },
          { key: 'tax', value: 16000, color: 'var(--chart-expense)' },
        ]}
      />
      <Legend
        items={[
          {
            label: 'Net',
            color: 'var(--chart-income)',
            marker: 'square',
            amount: <Amount cents={210000} whole sign="none" tone="plain" />,
          },
          { label: 'Cotisations', color: 'var(--chart-7)', marker: 'square' },
          { label: 'Resto', color: 'var(--chart-5)', marker: 'square' },
          { label: 'Impôt', color: 'var(--chart-expense)', marker: 'square' },
        ]}
      />
    </div>
  ),
}
