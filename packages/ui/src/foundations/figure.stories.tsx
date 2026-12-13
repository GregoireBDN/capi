import type { Meta, StoryObj } from '@storybook/react-vite'
import { ChevronRightIcon, ShoppingCartIcon, UtensilsIcon } from 'lucide-react'

/**
 * Direction E « Net chiffré » (#1086, #1087): the top of a screen sits on
 * the page (the big figure, its bar, its legend), cards only for what is
 * tapped. `font-figure` is Instrument Serif italic, one per screen: 60px on
 * a page, 54px in a card, cents at 60 %. Rows keep today's sizes (64px,
 * amounts bold 22px, lists 19px). Synthetic amounts only.
 */
const meta: Meta = {
  title: 'Foundations/Grand chiffre',
  parameters: { layout: 'fullscreen' },
  tags: ['!autodocs'],
}

export default meta

type Story = StoryObj

function Figure({
  euros,
  cents,
  size,
}: {
  euros: string
  cents: string
  size: 60 | 54
}) {
  return (
    <p className="font-figure whitespace-nowrap" style={{ fontSize: size }}>
      {euros}
      <span className="text-[0.6em] tracking-normal">,{cents} €</span>
    </p>
  )
}

const ROWS = [
  {
    icon: ShoppingCartIcon,
    fill: 'var(--chart-1)',
    name: 'Courses',
    left: '182 €',
    used: 54,
  },
  {
    icon: UtensilsIcon,
    fill: 'var(--chart-4)',
    name: 'Restaurants',
    left: '12 €',
    used: 88,
  },
]

function Screen() {
  return (
    <div className="bg-background text-foreground w-[390px] space-y-4 rounded-[1.6rem] p-4 shadow-[0_0_0_1px_rgb(0_0_0/8%)]">
      {/* The top of the screen, on the page: no card. */}
      <div className="space-y-2 px-1">
        <p className="text-muted-foreground text-[16.5px]">Reste à dépenser</p>
        <Figure euros="1 248" cents="60" size={60} />
        <div className="flex h-3.5 gap-[3px] overflow-hidden rounded-full bg-glass-fill">
          <span className="bg-chart-7 h-full w-[18%]" />
          <span className="bg-chart-1 h-full w-[46%]" />
        </div>
        <div className="text-muted-foreground flex gap-3 text-[16px]">
          <span>● Payé</span>
          <span>● Prévu</span>
        </div>
      </div>
      {/* What is tapped: one card per row. */}
      {ROWS.map(({ icon: Icon, fill, name, left, used }) => (
        <button
          key={name}
          type="button"
          className="glass-card rounded-card relative flex min-h-[64px] w-full items-center gap-3 overflow-hidden px-4 text-left text-[19px]"
        >
          <span
            aria-hidden
            className="flat-fill absolute inset-y-0 left-0"
            style={{ ['--fill' as string]: fill, width: `${100 - used}%` }}
          />
          <Icon className="relative size-6" style={{ color: fill }} />
          <span className="relative flex-1 font-medium">{name}</span>
          <span className="relative text-[22px] font-bold tabular-nums">
            {left}
          </span>
          <ChevronRightIcon className="text-muted-foreground relative size-5" />
        </button>
      ))}
      <div className="glass-card rounded-card space-y-1 p-4">
        <p className="text-muted-foreground text-[16.5px]">Patrimoine</p>
        <Figure euros="24 310" cents="05" size={54} />
      </div>
      <div className="flex justify-center">
        <span className="glass-key grid size-[50px] place-items-center rounded-full text-2xl">
          +
        </span>
      </div>
    </div>
  )
}

/** Switch light / dark in the toolbar. */
export const Ecran: Story = {
  render: () => (
    <div className="bg-background min-h-svh p-6">
      <Screen />
    </div>
  ),
}
