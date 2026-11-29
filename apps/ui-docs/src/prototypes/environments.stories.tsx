import type { Meta, StoryObj } from '@storybook/react-vite'
import { cn } from '@capi/ui'
import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EllipsisVerticalIcon,
  FlaskConicalIcon,
  LaptopIcon,
  LockIcon,
  MenuIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  TrainFrontIcon,
} from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'

import wordmark from '../../../web/public/brand/capi-nom.svg?url'
import wordmarkLight from '../../../web/public/brand/capi-nom-clair.svg?url'

/**
 * Prototypes for #581: tell local, staging and production apart at a glance.
 * Three directions, each shown with the header, the month bar and the top of
 * the phone sheet, in the three environments, light and dark. Deleted by the
 * PR that builds the owner's choice (#351).
 */
const meta: Meta = {
  title: 'Prototypes/#581 Environnements',
  parameters: { layout: 'fullscreen' },
  tags: ['!autodocs'],
}

export default meta

type Story = StoryObj
type Env = 'local' | 'staging' | 'production'
type Direction = 'A' | 'B' | 'C'

const ENVS: Env[] = ['local', 'staging', 'production']
const ENV_LABEL: Record<Env, string> = {
  local: 'Local · ton Mac',
  staging: 'Staging · démo',
  production: 'Production · tes vraies données',
}

/* Banner colours (`--env-banner*`), dark text ≥ 4.5:1 on each. */
const LOCAL_BANNER = {
  light: {
    '--env-banner': 'oklch(0.86 0.085 300)',
    '--env-banner-foreground': 'oklch(0.25 0.07 300)',
    '--env-banner-muted-foreground': 'oklch(0.4 0.09 300)',
  },
  dark: {
    '--env-banner': 'oklch(0.74 0.12 300)',
    '--env-banner-foreground': 'oklch(0.2 0.06 300)',
    '--env-banner-muted-foreground': 'oklch(0.32 0.08 300)',
  },
} as const

const HATCH =
  'repeating-linear-gradient(135deg, oklch(1 0 0 / 22%) 0 8px, transparent 8px 16px)'

/* ------------------------------------------------------------- badges */

function Disc({
  gradient,
  shadow,
  children,
  title,
  className,
}: {
  gradient: string
  shadow: string
  children: ReactNode
  title: string
  className?: string
}) {
  return (
    <span
      title={title}
      className={cn(
        'grid size-7 shrink-0 place-items-center rounded-full text-white',
        className,
      )}
      style={{
        backgroundImage: gradient,
        boxShadow: `0 4px 12px -4px ${shadow}, inset 0 1px 0 rgb(255 255 255 / 35%)`,
      }}
    >
      {children}
      <span className="sr-only">{title}</span>
    </span>
  )
}

const ICON = 'size-[0.8rem]'

function LocalDisc() {
  return (
    <Disc
      title="Local · port 3001"
      gradient="linear-gradient(135deg,#a78bfa,#6d28d9)"
      shadow="rgb(109 40 217 / 70%)"
    >
      <LaptopIcon aria-hidden className={ICON} strokeWidth={2.4} />
    </Disc>
  )
}

function StagingDisc() {
  return (
    <Disc
      title="Staging"
      gradient="linear-gradient(135deg,#34d399,#0d9488)"
      shadow="rgb(13 148 136 / 70%)"
    >
      <FlaskConicalIcon aria-hidden className={ICON} strokeWidth={2.4} />
    </Disc>
  )
}

function ProductionDisc() {
  return (
    <Disc
      title="Production · vraies données"
      gradient="linear-gradient(135deg,#60a5fa,#1d4ed8)"
      shadow="rgb(29 78 216 / 60%)"
      className="size-6"
    >
      <ShieldCheckIcon
        aria-hidden
        className="size-[0.7rem]"
        strokeWidth={2.4}
      />
    </Disc>
  )
}

/** B: a pill with an icon and a word beside the name. */
function Pill({ env, compact = false }: { env: Env; compact?: boolean }) {
  const styles: Record<Env, string> = {
    local: 'bg-[#ede4ff] text-[#4c1d95] dark:bg-[#3b2a66] dark:text-[#e4d8ff]',
    staging:
      'bg-[#fbe7a1] text-[#5c4300] dark:bg-[#4d3d0a] dark:text-[#fbe7a1]',
    production:
      'bg-[#dcebff] text-[#123f8c] dark:bg-[#17305e] dark:text-[#cfe0ff]',
  }
  const Icon = {
    local: LaptopIcon,
    staging: FlaskConicalIcon,
    production: LockIcon,
  }[env]
  const word = { local: 'Local', staging: 'Staging', production: 'Réel' }[env]
  return (
    <span
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[0.6rem] font-bold tracking-wide uppercase',
        compact && 'h-6 px-2 text-[0.5rem]',
        styles[env],
      )}
    >
      {!compact && (
        <Icon aria-hidden className="size-[0.65rem]" strokeWidth={2.6} />
      )}
      {word}
    </span>
  )
}

/** C: production's discreet marker, a live dot on the name. */
function LiveDot() {
  return (
    <span
      title="Production · vraies données"
      className="relative -ml-1 size-2.5 self-start rounded-full bg-[#16a34a] shadow-[0_0_0_2px_var(--background)]"
    >
      <span className="sr-only">Production</span>
    </span>
  )
}

/* ------------------------------------------------------------- chrome */

function bannerFor(
  direction: Direction,
  env: Env,
  dark: boolean,
): { className?: string; style?: CSSProperties } {
  if (direction === 'B') return {}
  if (env === 'staging') return { className: 'env-banner' }
  if (env === 'local') {
    const vars = LOCAL_BANNER[dark ? 'dark' : 'light'] as CSSProperties
    return {
      className: 'env-banner',
      style: direction === 'C' ? { ...vars, backgroundImage: HATCH } : vars,
    }
  }
  return {}
}

function Badge({
  direction,
  env,
  compact,
}: {
  direction: Direction
  env: Env
  compact?: boolean
}) {
  if (direction === 'B') return <Pill env={env} compact={compact} />
  if (env === 'local') return <LocalDisc />
  if (env === 'staging') return <StagingDisc />
  return direction === 'A' ? <ProductionDisc /> : <LiveDot />
}

function Wordmark({
  onBanner,
  className,
}: {
  onBanner: boolean
  className?: string
}) {
  return (
    <span className={cn('inline-flex shrink-0', className)}>
      <img
        src={wordmark}
        alt="Capi"
        className={cn('h-full w-auto', !onBanner && 'dark:hidden')}
      />
      {!onBanner && (
        <img
          src={wordmarkLight}
          alt=""
          className="hidden h-full w-auto dark:block"
        />
      )}
    </span>
  )
}

function Round({ children }: { children: ReactNode }) {
  return (
    <span className="bg-glass-fill text-foreground grid size-11 shrink-0 place-items-center rounded-full">
      {children}
    </span>
  )
}

function Key({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'glass-key grid h-12 shrink-0 place-items-center rounded-full text-sm font-semibold',
        className,
      )}
    >
      {children}
    </span>
  )
}

function Phone({
  direction,
  env,
  dark,
}: {
  direction: Direction
  env: Env
  dark: boolean
}) {
  const banner = bannerFor(direction, env, dark)
  const onBanner = Boolean(banner.className)
  return (
    <div className="flex flex-col gap-2">
      <p className="text-foreground text-[0.62rem] font-semibold">
        {ENV_LABEL[env]}
      </p>
      <div
        data-glass-frame
        className="bg-background text-foreground relative w-[390px] overflow-hidden rounded-[28px] shadow-[0_20px_60px_-20px_rgb(0_0_0/45%)]"
      >
        {/* Header */}
        <div
          className={cn(
            'glass-chrome relative z-20 flex h-12 items-center gap-1 px-2',
            banner.className,
          )}
          style={banner.style}
        >
          <Round>
            <MenuIcon className="size-[1.1rem]" />
          </Round>
          <span className="flex h-11 items-center gap-2 px-1">
            <Wordmark onBanner={onBanner} className="h-8 translate-y-[9%]" />
            <Badge direction={direction} env={env} compact />
          </span>
          <span className="ml-auto flex items-center gap-2">
            <Round>
              <EllipsisVerticalIcon className="size-[1rem]" />
            </Round>
            <span className="bg-primary text-primary-foreground grid size-11 place-items-center rounded-full text-sm font-semibold">
              UT
            </span>
          </span>
        </div>
        {/* Month bar */}
        <div className="space-y-2 p-3">
          <div className="glass-bar flex items-center gap-2 rounded-full p-[4px]">
            <Key className="size-12">
              <ChevronLeftIcon className="size-[1rem]" />
            </Key>
            <Key className="flex flex-1 items-center justify-center gap-2 px-4">
              <span className="flex items-center gap-2">
                <CalendarIcon className="size-[0.9rem]" />
                Nov. 2026
              </span>
            </Key>
            <Key className="size-12 opacity-50 shadow-none">
              <ChevronRightIcon className="size-[1rem]" />
            </Key>
          </div>
          <section className="glass-card rounded-card space-y-3 p-4">
            {[
              {
                Icon: ShoppingCartIcon,
                tone: 'bg-[#eb6834]',
                label: 'Supermarché test',
                amount: '−42,18 €',
              },
              {
                Icon: TrainFrontIcon,
                tone: 'bg-[#3b82f6]',
                label: 'Passe transport',
                amount: '−86,40 €',
              },
            ].map(({ Icon, tone, label, amount }) => (
              <div key={label} className="flex items-center gap-3">
                <span
                  className={cn(
                    'grid size-9 place-items-center rounded-full text-white',
                    tone,
                  )}
                >
                  <Icon className="size-[0.85rem]" />
                </span>
                <span className="min-w-0 flex-1 text-sm font-medium">
                  {label}
                </span>
                <span className="text-sm font-semibold whitespace-nowrap">
                  {amount}
                </span>
              </div>
            ))}
          </section>
        </div>
        {/* The phone sheet's top */}
        <div className="px-3 pb-3">
          <p className="text-muted-foreground mb-1 text-[0.55rem] font-semibold tracking-wide uppercase">
            Menu ☰ ouvert
          </p>
          <div className="bg-card overflow-hidden rounded-2xl shadow-lg">
            <div
              className={cn(
                'flex min-h-14 items-center gap-2 p-2',
                banner.className,
              )}
              style={banner.style}
            >
              <Wordmark onBanner={onBanner} className="h-10" />
              <Badge direction={direction} env={env} />
            </div>
            <div className="text-foreground space-y-1 p-3 text-sm">
              <p>Tableau de bord</p>
              <p className="text-muted-foreground">Comptes</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Board({ direction, title }: { direction: Direction; title: string }) {
  return (
    <div className="space-y-6 p-6" style={{ fontSize: 22 }}>
      <h2 className="text-foreground text-lg font-bold">{title}</h2>
      {[false, true].map((dark) => (
        <div
          key={String(dark)}
          className={cn(
            'bg-background flex flex-wrap gap-6 rounded-3xl p-6',
            dark ? 'dark' : 'light',
          )}
        >
          {ENVS.map((env) => (
            <Phone key={env} direction={direction} env={env} dark={dark} />
          ))}
        </div>
      ))}
    </div>
  )
}

/** A · Trois bandeaux: each environment its own header colour. */
export const A: Story = {
  name: 'A · Trois bandeaux',
  render: () => (
    <Board
      direction="A"
      title="A · Trois bandeaux : local violet, staging jaune, production bleue avec un bouclier"
    />
  ),
}

/** B · Étiquettes: the header stays as in production, a labelled pill. */
export const B: Story = {
  name: 'B · Étiquettes',
  render: () => (
    <Board
      direction="B"
      title="B · Étiquettes : en-tête normal partout, un mot à côté du nom"
    />
  ),
}

/** C · Chantier: local hatched violet, staging yellow, production a dot. */
export const C: Story = {
  name: 'C · Chantier',
  render: () => (
    <Board
      direction="C"
      title="C · Chantier : local hachuré, staging jaune, production un point vert"
    />
  ),
}
