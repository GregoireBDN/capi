import { cn } from '@capi/ui/lib/utils'
import { BanIcon, CheckIcon, ChevronDownIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { moduleColour } from '#/components/modules-settings'
import { useModules } from '#/lib/modules'
import { CAPABILITY_PANELS } from './capabilities'
import type { Capability } from './capabilities'

const ROW = 'flex items-start gap-3 px-3 py-2'

/** An icon on its colour's tint (greyed when `colour` is absent). */
function Tinted({
  icon: Icon,
  colour,
  small,
}: {
  icon: LucideIcon
  colour?: string
  small?: boolean
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center',
        small
          ? 'size-[28px] rounded-[8px] [&_svg]:size-[16px]'
          : 'size-[36px] rounded-[10px] [&_svg]:size-[20px]',
        !colour && 'bg-muted text-muted-foreground/60',
      )}
      style={
        colour
          ? {
              color: colour,
              background: `color-mix(in oklab, ${colour} 14%, var(--card))`,
            }
          : undefined
      }
    >
      <Icon />
    </span>
  )
}

/** An open panel's row: what it does, how, and something to ask it. */
function Row({
  icon,
  colour,
  title,
  detail,
  ask,
  off,
  testId,
}: {
  icon: LucideIcon
  colour?: string
  title: string
  detail: string
  ask?: string
  off?: boolean
  testId?: string
}) {
  return (
    <li
      data-testid={testId}
      data-on={testId ? !off : undefined}
      className={ROW}
    >
      <Tinted icon={icon} colour={off ? undefined : colour} />
      <span className="block min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span
            className={cn(
              'min-w-0 flex-1 text-[15px] font-medium',
              off && 'text-muted-foreground',
            )}
          >
            {title}
          </span>
          {off && (
            <span className="bg-muted text-muted-foreground shrink-0 rounded-full px-2.5 py-0.5 text-[13px]">
              Coupé
            </span>
          )}
        </span>
        <span className="text-muted-foreground block text-[13px] leading-snug">
          {detail}
        </span>
        {ask && !off && (
          <span className="text-foreground/80 mt-1 block text-[13px] italic">
            {ask}
          </span>
        )}
      </span>
    </li>
  )
}

/**
 * A panel closed at first (the owner, 2026-12-13: « moins d’info à la
 * première visualisation »): its title and its rows' icons; a tap opens
 * the rows with their words.
 */
function Panel({
  label,
  icons,
  children,
}: {
  label: string
  icons: readonly { key: string; icon: LucideIcon; colour?: string }[]
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div role="group" aria-label={label} className="glass-card rounded-card">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((was) => !was)}
        className="focus-visible:ring-ring/50 flex min-h-14 w-full items-center gap-3 rounded-[inherit] px-3 py-2 text-left outline-none focus-visible:ring-3"
      >
        <span className="min-w-0 flex-1 text-[15px] font-semibold">
          {label}
        </span>
        <span className="flex shrink-0 gap-1">
          {icons.map(({ key, icon, colour }) => (
            <Tinted key={key} icon={icon} colour={colour} small />
          ))}
        </span>
        <ChevronDownIcon
          aria-hidden
          className={cn(
            'text-muted-foreground size-5 shrink-0 transition-transform',
            open && 'rotate-180',
          )}
        />
      </button>
      {open && (
        <ul id={id} className="pb-2">
          {children}
        </ul>
      )}
    </div>
  )
}

const colourOf = (capability: Capability) =>
  capability.module ? moduleColour(capability.module) : 'var(--primary)'

/**
 * « Ce que l’assistant peut faire » (#1054, any assistant since #1055; the owner: words he reads at once,
 * « mieux ranger », then panels that unfold): its rules, then one panel per
 * theme (« L’essentiel », then the sections of Réglages › Modules), each
 * closed on its title and icons, open on a row per part with what Claude
 * does, how, and something to ask it; a switched-off module's icon greyed,
 * its row « Coupé ».
 */
export function CapabilityGrid() {
  const isOn = useModules()
  const on = (capability: Capability) =>
    capability.module === undefined || isOn(capability.module)
  return (
    <section className="space-y-3" aria-labelledby="claude-can-do">
      <h2
        id="claude-can-do"
        className="text-muted-foreground px-1 text-sm font-medium"
      >
        Ce que l’assistant peut faire
      </h2>
      <Panel
        label="Ses règles"
        icons={[
          { key: 'ask', icon: CheckIcon, colour: 'var(--success)' },
          { key: 'never', icon: BanIcon, colour: 'var(--destructive)' },
        ]}
      >
        <Row
          icon={CheckIcon}
          colour="var(--success)"
          title="Vous demande avant de modifier"
          detail="Il montre d’abord un aperçu ; rien ne change sans votre oui."
        />
        <Row
          icon={BanIcon}
          colour="var(--destructive)"
          title="Ne supprime jamais rien"
          detail="Ni opération, ni compte, ni accès, ni votre connexion."
        />
      </Panel>
      {CAPABILITY_PANELS.map((panel) => (
        <Panel
          key={panel.label}
          label={panel.label}
          icons={panel.items.map((capability) => ({
            key: capability.key,
            icon: capability.icon,
            colour: on(capability) ? colourOf(capability) : undefined,
          }))}
        >
          {panel.items.map((capability) => (
            <Row
              key={capability.key}
              testId={`capability-${capability.key}`}
              icon={capability.icon}
              colour={colourOf(capability)}
              title={capability.does}
              detail={capability.detail}
              ask={capability.ask}
              off={!on(capability)}
            />
          ))}
        </Panel>
      ))}
    </section>
  )
}
