import type { Meta, StoryObj } from '@storybook/react-vite'

import { CardRow, CardRows } from './card-rows'

const meta = {
  title: 'Components/CardRows',
  component: CardRows,
} satisfies Meta<typeof CardRows>

export default meta
type Story = StoryObj<typeof meta>

const ROWS = [
  { name: 'Compte courant', value: '7 004 €' },
  { name: 'Livret A', value: '10 819 €', note: 'au 28 nov.' },
  { name: 'Titres-restaurant', value: '56 €' },
]

/** One line or two: the same gap and the same corners. */
export const Default: Story = {
  render: () => (
    <CardRows className="max-w-sm">
      {ROWS.map((row) => (
        <CardRow key={row.name} asChild>
          <a href="#">
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{row.name}</span>
              {row.note && (
                <span className="text-muted-foreground block text-xs">
                  {row.note}
                </span>
              )}
            </span>
            <span className="font-semibold tabular-nums">{row.value}</span>
          </a>
        </CardRow>
      ))}
    </CardRows>
  ),
}
