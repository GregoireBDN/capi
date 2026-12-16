import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'

import { Amount } from './amount'
import { Legend } from './legend'

const meta = {
  title: 'Charts/Legend',
  component: Legend,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The names and figures of a bar or a chart (#1102). A dot, a square (a bar part), an arrow for money in or out, or hatched for what is to come. Discreet mode hides the figures (`Amount`), never the names.',
      },
    },
  },
  args: {
    items: [
      {
        label: 'Entrées',
        color: 'var(--chart-income)',
        marker: 'in',
        amount: <Amount cents={210000} whole />,
      },
      {
        label: 'Sorties',
        color: 'var(--chart-expense)',
        marker: 'out',
        amount: <Amount cents={-164000} whole tone="plain" />,
      },
    ],
  },
} satisfies Meta<typeof Legend>

export default meta
type Story = StoryObj<typeof meta>

/* Synthetic data only. */

export const InAndOut: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Entrées')).toBeInTheDocument()
    await expect(canvas.getByText('+2 100 €')).toBeInTheDocument()
  },
}

export const Markers: Story = {
  args: {
    items: [
      { label: 'Point', color: 'var(--chart-1)' },
      { label: 'Carré', color: 'var(--chart-2)', marker: 'square' },
      { label: 'Entrée', color: 'var(--chart-income)', marker: 'in' },
      { label: 'Sortie', color: 'var(--chart-expense)', marker: 'out' },
      { label: 'À venir', color: 'var(--chart-1)', marker: 'hatch' },
    ],
  },
}

export const AsAList: Story = {
  args: {
    layout: 'list',
    items: [
      { label: 'Bitcoin', color: 'var(--chart-1)', amount: '60 %' },
      { label: 'Ether', color: 'var(--chart-2)', amount: '30 %' },
      {
        label: 'Un nom de réserve beaucoup trop long pour la ligne',
        color: 'var(--chart-3)',
        amount: '10 %',
      },
    ],
  },
  decorators: [
    (Story) => (
      <div className="w-64">
        <Story />
      </div>
    ),
  ],
}
