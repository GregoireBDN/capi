import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent } from 'storybook/test'
import { RefreshCwIcon, ShieldCheckIcon, WalletIcon } from 'lucide-react'

import { Card, CardContent } from './card'
import { Fact, FactList } from './fact-list'
import { IconDisc } from './icon-disc'
import { ItemRow } from './item-row'
import { Meter } from './meter'

const meta = {
  title: 'Display/ItemRow',
  component: ItemRow,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The one list row of direction E (#1101): a disc, the name on one line, at most one short line, the amount on the right, a chevron when it opens something. No dividers: rows are spaced inside a card, or each row is its own white card (`variant="card"`). `meter` adds a bar under the name and the amount; `open` makes it fold out; `density="compact"` is a dense read-only line (a report, a sheet).',
      },
    },
  },
  args: { title: 'Netflix' },
} satisfies Meta<typeof ItemRow>

export default meta
type Story = StoryObj<typeof meta>

/* Synthetic data only. */

const bar = (share: number, color: string) => (
  <Meter value={share} max={1} color={color} />
)

export const InACard: Story = {
  render: () => (
    <Card className="w-[22rem]">
      <CardContent>
        <ul className="-mx-2 space-y-0.5">
          <li>
            <ItemRow
              onClick={() => {}}
              leading={<IconDisc color="var(--chart-7)" monogram="Netflix" />}
              title="Netflix"
              subtitle={
                <>
                  <RefreshCwIcon aria-hidden />
                  <span>le 27 déc.</span>
                </>
              }
              amount="14,99 €"
            />
          </li>
          <li>
            <ItemRow
              onClick={() => {}}
              leading={<IconDisc color="var(--chart-1)" monogram="Eau" />}
              title="Eau de Paris, un nom bien trop long pour la ligne"
              subtitle="tous les 3 mois"
              amount="84 €"
              amountNote={
                <span className="text-muted-foreground">/ 3 mois</span>
              }
            />
          </li>
          <li>
            <ItemRow
              leading={
                <IconDisc>
                  <WalletIcon />
                </IconDisc>
              }
              title="Compte courant"
              amount="1 234,56 €"
            />
          </li>
        </ul>
      </CardContent>
    </Card>
  ),
  play: async ({ canvas }) => {
    const buttons = canvas.getAllByRole('button')
    await expect(buttons).toHaveLength(2)
    // Every target is at least 44px high (the app's 22px root: 2.75rem).
    for (const button of buttons)
      await expect(
        button.getBoundingClientRect().height,
      ).toBeGreaterThanOrEqual(44)
  },
}

export const WithMeter: Story = {
  render: () => (
    <Card className="w-[22rem]">
      <CardContent>
        <ul className="-mx-2 space-y-1">
          <li>
            <ItemRow
              leading={<IconDisc color="var(--chart-7)" monogram="Spotify" />}
              title="Spotify"
              amount="11,99 €"
              meter={bar(0.9, 'var(--chart-7)')}
              subtitle="dans 3 jours"
              amountNote="+1 €"
            />
          </li>
          <li>
            <ItemRow
              leading={<IconDisc color="var(--chart-2)" monogram="Courses" />}
              title="Courses"
              amount="412 €"
              meter={bar(0.55, 'var(--chart-2)')}
            />
          </li>
        </ul>
      </CardContent>
    </Card>
  ),
}

function Unfolding() {
  return (
    <Card className="w-[22rem]">
      <CardContent>
        <ul className="-mx-2">
          <li>
            <ItemRow
              open={false}
              onClick={() => {}}
              leading={<IconDisc color="#f7931a">BTC</IconDisc>}
              title="Bitcoin"
              subtitle="0,0123 BTC"
              amount="1 052,00 €"
              amountNote={<span className="text-chart-delta-good">+2,1 %</span>}
            />
            <div className="px-2 pt-1 text-xs">
              <FactList layout="tiles">
                <Fact label="Investi">900,00 €</Fact>
                <Fact label="Résultat" note="+16,9 %">
                  +152,00 €
                </Fact>
                <Fact label="Cours" note="il y a 2 min">
                  85 528 €
                </Fact>
              </FactList>
            </div>
          </li>
        </ul>
      </CardContent>
    </Card>
  )
}

export const FoldsOut: Story = {
  render: () => <Unfolding />,
  play: async ({ canvas }) => {
    const row = canvas.getByRole('button')
    await expect(row).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(row)
  },
}

export const OwnCard: Story = {
  render: () => (
    <ul className="w-[22rem] space-y-2">
      <li>
        <ItemRow
          variant="card"
          onClick={() => {}}
          leading={
            <IconDisc color="var(--primary)" tone="tint" shape="tile">
              <ShieldCheckIcon />
            </IconDisc>
          }
          title="Passkeys"
          trailing={
            <IconDisc size="lg" label="2 passkeys" className="bg-success/15">
              2
            </IconDisc>
          }
        />
      </li>
    </ul>
  ),
}

/** `wrapSubtitle`: names under the name, all of them read (#1896). */
export const WrappedSubtitle: Story = {
  render: () => (
    <ItemRow
      variant="card"
      wrapSubtitle
      className="w-[17rem]"
      leading={
        <IconDisc size="lg">
          <ShieldCheckIcon />
        </IconDisc>
      }
      title="Valeurs estimées"
      subtitle="PEA, Compte-titres, Assurance vie, PEE Acme"
    />
  ),
}

/** `wrapTitle`: a setting's name on two lines before it is cut (#1543). */
export const WrappedTitle: Story = {
  render: () => (
    <ItemRow
      variant="card"
      wrapTitle
      className="w-[13rem]"
      onClick={() => {}}
      leading={
        <IconDisc color="var(--primary)" tone="tint">
          <ShieldCheckIcon />
        </IconDisc>
      }
      title="Double authentification"
    />
  ),
}

export const Compact: Story = {
  render: () => (
    <ul className="w-[18rem] space-y-1">
      <li>
        <ItemRow
          density="compact"
          leading={
            <IconDisc
              size="sm"
              color="var(--chart-1)"
              tone="tint"
              monogram="Loyer"
            />
          }
          title="Loyer"
          amount={<span className="text-chart-delta-bad">+40 €</span>}
        />
      </li>
      <li>
        <ItemRow
          density="compact"
          leading={
            <IconDisc
              size="sm"
              color="var(--chart-3)"
              tone="tint"
              monogram="Sport"
            />
          }
          title="Sport"
          amount={<span className="text-chart-delta-good">−12 €</span>}
        />
      </li>
    </ul>
  ),
}

/** The short line has the whole width under the name and the amount (#1555). */
export const AmountOnTitle: Story = {
  render: () => (
    <ul className="w-[19rem] space-y-2">
      <li>
        <ItemRow
          variant="card"
          wrapTitle
          amountOnTitle
          onClick={() => {}}
          leading={<IconDisc color="var(--primary)" monogram="Librairie" />}
          title="Librairie du centre"
          subtitle="30 déc. 2026 · Apple Pay"
          amount="−24,90 €"
        />
      </li>
    </ul>
  ),
}
