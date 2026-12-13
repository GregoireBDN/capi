import { cn } from '@capi/ui/lib/utils'
import { BanIcon, CheckIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { moduleColour } from '#/components/modules-settings'
import { useModules } from '#/lib/modules'
import { CAPABILITY_PANELS } from './capabilities'
import type { Capability } from './capabilities'

const ROW = 'flex min-h-14 items-center gap-3 px-3 py-2'

/** A row's icon on its colour's tint (greyed when `colour` is absent). */
function Tinted({ icon: Icon, colour }: { icon: LucideIcon; colour?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-[36px] shrink-0 place-items-center rounded-[10px] [&_svg]:size-[20px]',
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

/** Its two lines: what it does, then how in a few words. */
function Words({
  title,
  detail,
  off,
}: {
  title: string
  detail: string
  off?: boolean
}) {
  return (
    <span className="block min-w-0 flex-1">
      <span
        className={cn(
          'block text-[15px] font-medium',
          off && 'text-muted-foreground',
        )}
      >
        {title}
      </span>
      <span className="text-muted-foreground block text-[13px] leading-snug">
        {detail}
      </span>
    </span>
  )
}

function CapabilityRow({
  capability: { key, does, detail, icon, module },
  on,
}: {
  capability: Capability
  on: boolean
}) {
  const colour = module ? moduleColour(module) : 'var(--primary)'
  return (
    <li data-testid={`capability-${key}`} data-on={on} className={ROW}>
      <Tinted icon={icon} colour={on ? colour : undefined} />
      <Words title={does} detail={detail} off={!on} />
      {!on && (
        <span className="bg-muted text-muted-foreground shrink-0 rounded-full px-2.5 py-0.5 text-[13px]">
          Coupé
        </span>
      )}
    </li>
  )
}

/**
 * « Ce que Claude peut faire » (#1054; the owner wanted words he reads at
 * once, then « mieux ranger » in panels): its two rules first, then one
 * titled panel per theme (« L’essentiel », then the sections of Réglages ›
 * Modules), a row per part saying what Claude does there and how, in the
 * module's colour, greyed with « Coupé » while the module is off.
 */
export function CapabilityGrid() {
  const isOn = useModules()
  return (
    <section className="space-y-3" aria-labelledby="claude-can-do">
      <h2
        id="claude-can-do"
        className="text-muted-foreground px-1 text-sm font-medium"
      >
        Ce que Claude peut faire
      </h2>
      <ul aria-label="Ses règles" className="glass-card rounded-card py-1">
        <li className={ROW}>
          <Tinted icon={CheckIcon} colour="var(--success)" />
          <Words
            title="Vous demande avant de modifier"
            detail="Il montre un aperçu, vous dites oui"
          />
        </li>
        <li className={ROW}>
          <Tinted icon={BanIcon} colour="var(--destructive)" />
          <Words
            title="Ne supprime jamais rien"
            detail="Ni opération, ni compte, ni accès"
          />
        </li>
      </ul>
      {CAPABILITY_PANELS.map((panel) => (
        <div
          key={panel.label}
          role="group"
          aria-label={panel.label}
          className="glass-card rounded-card pt-3 pb-1"
        >
          <p className="px-3 text-[15px] font-semibold">{panel.label}</p>
          <ul>
            {panel.items.map((capability) => (
              <CapabilityRow
                key={capability.key}
                capability={capability}
                on={capability.module === undefined || isOn(capability.module)}
              />
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
