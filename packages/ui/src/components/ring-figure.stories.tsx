import type { Meta, StoryObj } from '@storybook/react-vite'

import { RingFigure } from './ring-figure'

const meta = {
  title: 'Data display/RingFigure',
  component: RingFigure,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'A share as a coloured ring around its figure (#944, « C · Anneau »), beside a card total: the savings rate, an investment result.',
      },
    },
  },
  argTypes: {
    value: { control: { type: 'range', min: 0, max: 1, step: 0.01 } },
    tone: {
      control: 'inline-radio',
      options: ['good', 'bad', 'warning', 'neutral'],
    },
  },
  args: { value: 0.31, label: '31 %', name: 'Taux d’épargne', tone: 'good' },
} satisfies Meta<typeof RingFigure>

export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}

export const Tones: Story = {
  render: () => (
    <div className="flex items-center gap-4">
      <RingFigure value={0.31} label="31 %" name="Taux d’épargne" tone="good" />
      <RingFigure value={0.446} label="−44,6 %" name="Résultat" tone="bad" />
      <RingFigure value={0.6} label="60 %" name="En cours" tone="neutral" />
      <RingFigure value={0.03} label="5 j" name="Accord" tone="warning" />
      <RingFigure value={0} label="0 %" name="Rien" />
    </div>
  ),
}
