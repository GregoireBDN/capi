import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  BitcoinIcon,
  CalendarRangeIcon,
  FileUpIcon,
  LandmarkIcon,
  NotebookPenIcon,
  PiggyBankIcon,
  RepeatIcon,
  UsersRoundIcon,
} from 'lucide-react'
import { expect, within } from 'storybook/test'

import { NavTile, NavTiles } from './nav-tile'

const meta = {
  title: 'Navigation/NavTile',
  component: NavTiles,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The tiles of the phone’s Menu screen (#709): an opaque card per page (`card-surface`), its icon in a square tinted with one chart hue (like `CategoryIcon`), its name, at most one short fact under it. Two a row on a phone, three from `sm` up. Pass a router `Link` with `asChild`.',
      },
    },
  },
} satisfies Meta<typeof NavTiles>

export default meta
type Story = StoryObj<typeof meta>

function Tiles() {
  return (
    <nav aria-label="Toutes les pages" className="bg-background max-w-md">
      <NavTiles>
        <NavTile
          href="#"
          icon={<NotebookPenIcon />}
          label="Bilan du mois"
          tone="violet"
        />
        <NavTile
          href="#"
          icon={<CalendarRangeIcon />}
          label="Bilan de l’année"
          tone="violet"
        />
        <NavTile
          href="#"
          icon={<RepeatIcon />}
          label="Abonnements"
          tone="orange"
        />
        <NavTile href="#" icon={<LandmarkIcon />} label="Comptes" tone="blue" />
        <NavTile
          href="#"
          icon={<PiggyBankIcon />}
          label="Épargne"
          tone="green"
        />
        <NavTile href="#" icon={<BitcoinIcon />} label="Crypto" tone="amber" />
        <NavTile
          href="#"
          icon={<UsersRoundIcon />}
          label="Dépenses partagées"
          tone="pink"
          dot
          dotLabel="On me doit de l’argent"
        />
        <NavTile href="#" icon={<FileUpIcon />} label="Relevés" tone="muted" />
      </NavTiles>
    </nav>
  )
}

export const Default: Story = {
  render: () => <Tiles />,
  play: async ({ canvasElement }) => {
    const links = within(canvasElement).getAllByRole('link')
    await expect(links).toHaveLength(8)
    await expect(links[6]).toHaveAccessibleName(/Dépenses partagées/)
  },
}

export const Phone: Story = {
  render: () => <Tiles />,
  globals: { viewport: { value: 'mobile', isRotated: false } },
}
