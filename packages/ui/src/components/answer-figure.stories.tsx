import type { Meta, StoryObj } from '@storybook/react-vite'

import { HIDDEN_AMOUNT } from '../lib/discreet'
import { AnswerFigure, FigurePill } from './answer-figure'
import { Button } from './button'
import { RingFigure } from './ring-figure'

const meta = {
  title: 'Display/AnswerFigure',
  component: AnswerFigure,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The one big figure of a screen (#434, direction E #1089): a few muted words, the figure in narrow Instrument Sans (#1162; 56px on a page, 50px in a card, whole euros), how far the month goes in a small pill, then what explains it. It sits on the page, never in a card of its own. Synthetic amounts only.',
      },
    },
  },
  args: {
    label: 'Reste à dépenser',
    value: '1 727 €',
    pill: (
      <FigurePill
        fill={13 / 31}
        sentence="Mois en cours : données jusqu’au 13 déc."
      >
        au 13 déc. · mois en cours
      </FigurePill>
    ),
  },
  render: (args) => (
    <div className="bg-background w-[min(24rem,90vw)] p-4">
      <AnswerFigure {...args} />
    </div>
  ),
} satisfies Meta<typeof AnswerFigure>

export default meta
type Story = StoryObj<typeof meta>

/** Budget's « Reste à dépenser », the month still running. */
export const PartialMonth: Story = {}

/** A second figure said quietly after the first (Abonnements). */
export const Beside: Story = {
  args: {
    label: 'Chaque mois',
    value: '728 €',
    beside: '8 735 € par an',
    pill: undefined,
  },
}

/** Cents at 60 %: the euros read first. */
export const WithCents: Story = {
  args: { label: 'Chaque mois', value: '1 248,60 €', pill: undefined },
}

/** An amount to transfer keeps its cents (a person's refund). */
export const Exact: Story = {
  args: {
    label: 'Camille vous doit',
    value: '548,88 €',
    exact: true,
    pill: undefined,
  },
}

export const Good: Story = {
  args: { label: 'Épargné', value: '+430 €', tone: 'good' },
}

/** A calm red, never an alarm (#959). */
export const Bad: Story = {
  args: { label: 'Dépensé en plus', value: '−120 €', tone: 'bad' },
}

/** The month has no data yet: an empty dot, no figure compared. */
export const EmptyMonth: Story = {
  args: {
    value: '0 €',
    pill: (
      <FigurePill fill={0} sentence="Pas encore de données en décembre.">
        aucune donnée
      </FigurePill>
    ),
  },
}

/** « Mode discret »: the formatters print the hidden amount. */
export const Discreet: Story = {
  args: { value: HIDDEN_AMOUNT },
}

/** Opens what the figure is made of: label and figure are one button. */
export const Opens: Story = {
  args: {
    label: 'Novembre · net payé',
    value: '2 140 €',
    tone: 'good',
    pill: undefined,
    onOpen: () => {},
    openLabel: 'Novembre : net payé 2 140 €, ouvrir la fiche',
  },
}

/** A long day beside it on a narrow phone: smaller, never under it (#1896). */
export const NarrowBeside: Story = {
  args: {
    label: 'Solde',
    value: '110 819,40 €',
    pill: undefined,
    aside: (
      <span className="text-muted-foreground block text-right text-xs font-medium whitespace-nowrap">
        Au 22 déc. 2026
      </span>
    ),
  },
  render: (args) => (
    <div className="bg-background w-[276px]">
      <AnswerFigure {...args} />
    </div>
  ),
}

/** Inside a card (Accueil, Investissements): 50px, a ring beside it. */
export const InACard: Story = {
  args: {
    label: undefined,
    size: 'card',
    value: '18 204,35 €',
    pill: undefined,
    aside: (
      <RingFigure value={0.12} label="+12 %" name="Résultat" tone="good" />
    ),
  },
  render: (args) => (
    <div className="bg-background w-[min(24rem,90vw)] p-4">
      <div className="card-surface rounded-card p-4">
        <AnswerFigure {...args} />
      </div>
    </div>
  ),
}

export const WithAction: Story = {
  args: {
    label: 'À revoir',
    value: '5',
    pill: undefined,
    children: <Button className="w-full">Revoir</Button>,
  },
}
