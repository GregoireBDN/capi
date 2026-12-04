import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  ActivityIcon,
  HouseIcon,
  LayoutGridIcon,
  PlusIcon,
  TargetIcon,
} from 'lucide-react'
import { expect, within } from 'storybook/test'

import { TabBar, TabBarAction, TabBarLink } from './tab-bar'

const meta = {
  title: 'Navigation/TabBar',
  component: TabBar,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The phone’s navigation at the bottom of the screen (#709, the owner’s « B · Le + au centre »): chrome glass like the header with its shadow above, five equal places, the current one in the light blue of `--month-band` with a primary icon, a count astride the icon’s pill, and the « + » as a round solid key in the middle. It clears the home indicator (`env(safe-area-inset-bottom)`) and sits in the layout’s flow, under the page’s scrolling area. Pass router `Link`s with `asChild`.',
      },
    },
  },
} satisfies Meta<typeof TabBar>

export default meta
type Story = StoryObj<typeof meta>

function Bar({ count = 3 }: { count?: number }) {
  return (
    <div className="bg-background flex h-[420px] flex-col">
      <div className="flex-1 space-y-3 p-4">
        <div className="glass-card rounded-card h-24" />
        <div className="glass-card rounded-card h-24" />
      </div>
      <TabBar aria-label="Navigation">
        <TabBarLink href="#" icon={<HouseIcon />} label="Accueil" active />
        <TabBarLink
          href="#"
          icon={<ActivityIcon />}
          label="Mouvements"
          count={count}
          countLabel="opérations à revoir"
        />
        <TabBarAction icon={<PlusIcon />} label="Ajouter" />
        <TabBarLink href="#" icon={<TargetIcon />} label="Budget" />
        <TabBarLink href="#" icon={<LayoutGridIcon />} label="Menu" />
      </TabBar>
    </div>
  )
}

export const Default: Story = {
  render: () => <Bar />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const nav = canvas.getByRole('navigation', { name: 'Navigation' })
    const links = within(nav).getAllByRole('link')
    await expect(links).toHaveLength(4)
    await expect(links[0]).toHaveAttribute('aria-current', 'page')
    await expect(
      within(nav).getByRole('button', { name: 'Ajouter' }),
    ).toBeVisible()
    // Every place at least 44px to the touch, the same width.
    for (const link of links) {
      const box = link.getBoundingClientRect()
      await expect(box.height).toBeGreaterThanOrEqual(44)
    }
    const widths = links.map((link) =>
      Math.round(link.getBoundingClientRect().width),
    )
    await expect(new Set(widths).size).toBe(1)
  },
}

/** 320px, the narrowest phone: « Mouvements » whole. */
export const Narrowest: Story = {
  render: () => (
    <div className="w-[320px]">
      <Bar count={128} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const label = within(canvasElement).getByText('Mouvements')
    const place = label.closest('li') as HTMLElement
    const text = label.getBoundingClientRect()
    const box = place.getBoundingClientRect()
    await expect(text.left).toBeGreaterThanOrEqual(box.left - 0.5)
    await expect(text.right).toBeLessThanOrEqual(box.right + 0.5)
  },
}

export const Phone: Story = {
  render: () => <Bar />,
  globals: { viewport: { value: 'mobile', isRotated: false } },
}
