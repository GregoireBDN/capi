import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  ArrowDownLeftIcon,
  ArrowLeftRightIcon,
  ArrowUpRightIcon,
  Building2Icon,
  PencilLineIcon,
  WalletIcon,
} from 'lucide-react'
import * as React from 'react'
import { expect, within } from 'storybook/test'

import { ChoiceTiles } from './choice-tiles'

const meta = {
  title: 'Forms/ChoiceTiles',
  component: ChoiceTiles,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The app’s one way to pick one option among a few (#396, #1103). `tiles`: equal pastel tiles without border, an icon over a short name, the chosen one tinted with its colour. `rows`: one option per row in the look of `OptionRow`, the chosen row solid primary with a check. `advance`: a tap moves on (a step of a sheet), rows end with a chevron. Radio semantics: an arrow key moves to the next option and chooses it.',
      },
    },
  },
  args: { options: [], value: '', onValueChange: () => {} },
} satisfies Meta<typeof ChoiceTiles>

export default meta
type Story = StoryObj<typeof meta>

const KINDS = [
  {
    value: 'expense',
    label: 'Dépense',
    icon: <ArrowUpRightIcon />,
    color: '#d97706',
  },
  {
    value: 'income',
    label: 'Revenu',
    icon: <ArrowDownLeftIcon />,
    color: '#16a34a',
  },
  {
    value: 'transfer',
    label: 'Virement',
    icon: <ArrowLeftRightIcon />,
    color: '#0284c7',
  },
] as const

function Kinds() {
  const [kind, setKind] = React.useState<string>('expense')
  return (
    <div className="max-w-sm">
      <ChoiceTiles
        aria-label="Type"
        options={KINDS}
        value={kind}
        onValueChange={setKind}
      />
    </div>
  )
}

export const Default: Story = {
  render: () => <Kinds />,
  play: async ({ canvasElement, userEvent, step }) => {
    const canvas = within(canvasElement)
    await step('A tap chooses a tile', async () => {
      await userEvent.click(canvas.getByRole('radio', { name: 'Revenu' }))
      await expect(canvas.getByRole('radio', { name: 'Revenu' })).toBeChecked()
    })
    await step('An arrow key chooses the next one', async () => {
      await userEvent.keyboard('{ArrowRight}')
      await expect(
        canvas.getByRole('radio', { name: 'Virement' }),
      ).toBeChecked()
    })
  },
}

function Providers() {
  const [provider, setProvider] = React.useState<string | null>(null)
  return (
    <div className="max-w-sm">
      <ChoiceTiles
        aria-label="Plateforme"
        columns={2}
        options={['Binance', 'Coinbase', 'Kraken', 'Autre…'].map((name) => ({
          value: name,
          label: name,
        }))}
        value={provider}
        onValueChange={setProvider}
      />
    </div>
  )
}

/** Without icons, on two columns: short names only. */
export const NamesOnly: Story = { render: () => <Providers /> }

function Rows() {
  const [paidWith, setPaidWith] = React.useState<string | null>('transfer')
  return (
    <div className="max-w-sm">
      <ChoiceTiles
        aria-label="Payé avec"
        layout="rows"
        options={[
          {
            value: 'transfer',
            label: 'Virement de Camille',
            description: '12 déc.',
            icon: <ArrowDownLeftIcon />,
            trailing: <span className="font-semibold tabular-nums">+40 €</span>,
          },
          {
            value: 'otherwise',
            label: 'Réglé autrement',
            icon: <WalletIcon />,
          },
        ]}
        value={paidWith}
        onValueChange={setPaidWith}
      />
    </div>
  )
}

/** One option per row: a name, a short line, a figure. */
export const RowsLayout: Story = {
  render: () => <Rows />,
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      canvas.getByRole('radio', { name: /Réglé autrement/ }),
    )
    await expect(
      canvas.getByRole('radio', { name: /Réglé autrement/ }),
    ).toBeChecked()
  },
}

function Steps() {
  const [picked, setPicked] = React.useState<string[]>([])
  return (
    <div className="max-w-sm space-y-3">
      <ChoiceTiles
        aria-label="D’où viennent ces cryptos ?"
        layout="rows"
        advance
        options={[
          {
            value: 'exchange',
            label: 'Une plateforme',
            description: 'Binance, Coinbase…',
            icon: <Building2Icon />,
          },
          {
            value: 'manual',
            label: 'Saisie manuelle',
            description: 'Un actif et sa quantité',
            icon: <PencilLineIcon />,
          },
        ]}
        value="exchange"
        onValueChange={(value) => setPicked((list) => [...list, value])}
      />
      <p className="text-muted-foreground text-sm">
        Suivant : {picked.join(', ') || '—'}
      </p>
    </div>
  )
}

/** A step of a sheet: a tap moves on, even on the option chosen before. */
export const Advance: Story = {
  render: () => <Steps />,
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('radio', { name: /Une plateforme/ }))
    await expect(canvas.getByText('Suivant : exchange')).toBeVisible()
  },
}

function Cards() {
  const [value, setValue] = React.useState<string | null>('wallet')
  return (
    <div className="panel-surface max-w-sm rounded-xl p-4">
      <ChoiceTiles
        aria-label="Relier à quoi ?"
        layout="cards"
        advance
        options={[
          {
            value: 'exchange',
            label: 'Une plateforme',
            description: 'Binance, Coinbase…',
            icon: <Building2Icon />,
            color: 'var(--chart-7)',
          },
          {
            value: 'wallet',
            label: 'Un wallet',
            description: 'Ledger, MetaMask…',
            icon: <PencilLineIcon />,
            color: 'var(--chart-1)',
          },
        ]}
        value={value}
        onValueChange={setValue}
      />
    </div>
  )
}

/**
 * The few big answers of a step (#1282): one white card each, a large disc
 * in its colour, ringed in it once chosen.
 */
export const CardsLayout: Story = {
  render: () => <Cards />,
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('radio', { name: /Une plateforme/ }))
    await expect(
      canvas.getByRole('radio', { name: /Une plateforme/ }),
    ).toBeChecked()
  },
}
