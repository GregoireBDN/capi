import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { ClockIcon, WalletIcon } from 'lucide-react'

import { Fact, FactList } from './fact-list'

const meta = {
  title: 'Display/FactList',
  component: FactList,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The details of a thing, label and value (#1101): `rows` in a sheet (label left, value right, 44px lines), `tiles` for figures (a line each on a narrow card, three tiles from 400px of card), `inline` for icons and a word in a row’s short line.',
      },
    },
  },
} satisfies Meta<typeof FactList>

export default meta
type Story = StoryObj<typeof meta>

/* Synthetic data only. */

export const Rows: Story = {
  render: () => (
    <FactList className="w-[20rem]">
      <Fact label="Peut">Lire</Fact>
      <Fact label="Dernière utilisation">il y a 2 h</Fact>
      <Fact label="Fin">dans 30 jours</Fact>
    </FactList>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Peut').tagName).toBe('DT')
  },
}

export const Tiles: Story = {
  render: () => (
    <div className="space-y-6 text-xs">
      {['w-[18rem]', 'w-[30rem]'].map((width) => (
        <div key={width} className={width}>
          <FactList layout="tiles">
            <Fact label="Investi">1 200,00 €</Fact>
            <Fact
              label="Résultat"
              valueClassName="text-chart-delta-good"
              note="+12,5 %"
            >
              +150,00 €
            </Fact>
            <Fact label="Cours" note="12 déc.">
              84,12 €
            </Fact>
          </FactList>
        </div>
      ))}
    </div>
  ),
}

export const Inline: Story = {
  render: () => (
    <p className="text-muted-foreground text-xs">
      <FactList layout="inline">
        <Fact label="Comptes" icon={<WalletIcon aria-hidden />}>
          3
        </Fact>
        <Fact label="Dernière connexion" icon={<ClockIcon aria-hidden />}>
          il y a 2 j
        </Fact>
      </FactList>
    </p>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('img', { name: 'Comptes' })).toBeVisible()
  },
}
