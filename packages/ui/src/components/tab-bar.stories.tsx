import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  ChartPieIcon,
  ArrowRightLeftIcon,
  HouseIcon,
  LayoutGridIcon,
  PlusIcon,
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
          'The phone’s navigation (#709, the owner’s « B · Le + au centre » in the look « C · Capsule flottante », the + « C1 · Dans la capsule »): refined after the App Store of iOS 26: a clear glass capsule (`glass-lens`) floating over the bottom of the page, which shows through it blurred, five equal places with 26px icons and no names (screen readers only), the current one in primary on a soft pill sliding there on a spring, a count astride an icon, and the « + » a round solid key inside the capsule that turns into ✕ while its sheet is open. It clears the home indicator (`env(safe-area-inset-bottom)`); place it in a positioned box over the scrolling area. Pass router `Link`s with `asChild`.',
      },
    },
  },
} satisfies Meta<typeof TabBar>

export default meta
type Story = StoryObj<typeof meta>

function Bar({ count = 3 }: { count?: number }) {
  return (
    <div className="bg-background relative flex h-[420px] flex-col">
      <div className="flex-1 space-y-3 p-4">
        <div className="card-surface rounded-card h-24" />
        <div className="card-surface rounded-card h-24" />
        {/* Something to show through the glass, blurred. */}
        <div className="card-surface rounded-card flex h-24 items-end justify-between p-4 text-xl font-semibold">
          <span>Ledger</span>
          <span>4 576 €</span>
        </div>
      </div>
      <TabBar aria-label="Navigation">
        <TabBarLink href="#" icon={<HouseIcon />} label="Accueil" active />
        <TabBarLink
          href="#"
          icon={<ArrowRightLeftIcon />}
          label="Mouvements"
          count={count}
          countLabel="opérations à revoir"
        />
        <TabBarAction icon={<PlusIcon />} label="Ajouter" />
        <TabBarLink href="#" icon={<ChartPieIcon />} label="Budget" />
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
    // The pill sits behind the current place.
    const pill = canvasElement.querySelector('[data-slot=tab-bar-pill]')
    const first = (links[0] as HTMLElement).getBoundingClientRect()
    const pillBox = (pill as HTMLElement).getBoundingClientRect()
    await expect(
      Math.abs(
        pillBox.left + pillBox.width / 2 - (first.left + first.width / 2),
      ),
    ).toBeLessThan(2)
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

/** 320px, the narrowest phone: icons alone, every place named for screen readers. */
export const Narrowest: Story = {
  render: () => (
    <div className="w-[320px]">
      <Bar count={128} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const nav = within(canvasElement).getByRole('navigation')
    await expect(
      within(nav).getByRole('link', { name: /Mouvements/ }),
    ).toBeInTheDocument()
  },
}

/** Four places instead of five (the admin site, #1682): the pill keeps to its own. */
export const FourPlaces: Story = {
  render: () => (
    <div className="bg-background relative h-[160px]">
      <TabBar aria-label="Navigation">
        <TabBarLink href="#" icon={<HouseIcon />} label="Accueil" />
        <TabBarLink href="#" icon={<ArrowRightLeftIcon />} label="Mouvements" />
        <TabBarLink href="#" icon={<ChartPieIcon />} label="Budget" />
        <TabBarLink href="#" icon={<LayoutGridIcon />} label="Menu" active />
      </TabBar>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const last = within(canvasElement).getByRole('link', { name: 'Menu' })
    const pill = canvasElement.querySelector('[data-slot=tab-bar-pill]')
    const middle = (element: Element) => {
      const box = element.getBoundingClientRect()
      return box.left + box.width / 2
    }
    await expect(Math.abs(middle(pill!) - middle(last))).toBeLessThan(2)
  },
}

export const Phone: Story = {
  render: () => <Bar />,
  globals: { viewport: { value: 'mobile', isRotated: false } },
}
