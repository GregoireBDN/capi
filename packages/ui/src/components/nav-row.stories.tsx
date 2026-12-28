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

import { NavRow, NavRows } from './nav-row'

const meta = {
  title: 'Navigation/NavRow',
  component: NavRows,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The rows of the Menu screen (#1584): one opaque card per page (`card-surface`), its icon in a square tinted with one chart hue (like `CategoryIcon`), its name, a chevron. One under the other on every screen. Pass a router `Link` with `asChild`.',
      },
    },
  },
} satisfies Meta<typeof NavRows>

export default meta
type Story = StoryObj<typeof meta>

function Rows() {
  return (
    <nav aria-label="Toutes les pages" className="bg-background max-w-md">
      <NavRows>
        <NavRow
          href="#"
          icon={<NotebookPenIcon />}
          label="Bilan du mois"
          tone="violet"
        />
        <NavRow
          href="#"
          icon={<CalendarRangeIcon />}
          label="Bilan de l’année"
          tone="violet"
        />
        <NavRow
          href="#"
          icon={<RepeatIcon />}
          label="Abonnements"
          tone="orange"
        />
        <NavRow href="#" icon={<LandmarkIcon />} label="Comptes" tone="blue" />
        <NavRow
          href="#"
          icon={<PiggyBankIcon />}
          label="Épargne"
          tone="green"
        />
        <NavRow href="#" icon={<BitcoinIcon />} label="Crypto" tone="amber" />
        <NavRow
          href="#"
          icon={<UsersRoundIcon />}
          label="Dépenses partagées"
          tone="pink"
          dot
          dotLabel="On me doit de l’argent"
        />
        <NavRow href="#" icon={<FileUpIcon />} label="Relevés" tone="muted" />
      </NavRows>
    </nav>
  )
}

export const Default: Story = {
  render: () => <Rows />,
  play: async ({ canvasElement }) => {
    const links = within(canvasElement).getAllByRole('link')
    await expect(links).toHaveLength(8)
    await expect(links[6]).toHaveAccessibleName(/Dépenses partagées/)
  },
}

export const Phone: Story = {
  render: () => <Rows />,
  globals: { viewport: { value: 'mobile', isRotated: false } },
}
