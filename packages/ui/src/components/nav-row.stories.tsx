import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  CalendarCheckIcon,
  FileUpIcon,
  LandmarkIcon,
  ListChecksIcon,
  NotebookPenIcon,
  PiggyBankIcon,
  UsersRoundIcon,
} from 'lucide-react'
import { expect, within } from 'storybook/test'

import { CountPill } from './notification-badge'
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
          'The Menu screen (#1934): one opaque card per block (`NavRows`, `card-surface`), a row per page: its white icon on a solid tile, one colour a block, its name, a chevron, at most a green dot or a count. The apps pass Phosphor « fill » icons. Pass a router `Link` with `asChild`.',
      },
    },
  },
} satisfies Meta<typeof NavRows>

export default meta
type Story = StoryObj<typeof meta>

function Blocks() {
  return (
    <nav
      aria-label="Toutes les pages"
      className="bg-background max-w-md space-y-[13px]"
    >
      <NavRows aria-label="À faire">
        <NavRow
          href="#"
          icon={<ListChecksIcon />}
          label="À faire"
          tone="blue"
          end={<CountPill value={8} label="à faire" />}
        />
      </NavRows>
      <NavRows aria-label="Au quotidien">
        <NavRow
          href="#"
          icon={<CalendarCheckIcon />}
          label="Abonnements"
          tone="pink"
        />
        <NavRow
          href="#"
          icon={<NotebookPenIcon />}
          label="Bilans"
          tone="pink"
        />
      </NavRows>
      <NavRows aria-label="Avoirs">
        <NavRow
          href="#"
          icon={<LandmarkIcon />}
          label="Patrimoine"
          tone="blue"
        />
        <NavRow
          href="#"
          icon={<PiggyBankIcon />}
          label="Réserves"
          tone="blue"
        />
        <NavRow
          href="#"
          icon={<UsersRoundIcon />}
          label="Remboursements"
          tone="blue"
          dot
          dotLabel="On me doit de l’argent"
        />
      </NavRows>
      <NavRows aria-label="Outils">
        <NavRow href="#" icon={<FileUpIcon />} label="Relevés" tone="violet" />
      </NavRows>
    </nav>
  )
}

export const Default: Story = {
  render: () => <Blocks />,
  play: async ({ canvasElement }) => {
    const links = within(canvasElement).getAllByRole('link')
    await expect(links).toHaveLength(7)
    await expect(links[5]).toHaveAccessibleName(
      /Remboursements · On me doit de l’argent/,
    )
  },
}

export const Phone: Story = {
  render: () => <Blocks />,
  globals: { viewport: { value: 'mobile', isRotated: false } },
}
