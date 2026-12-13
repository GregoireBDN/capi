import { cn } from '@capi/ui/lib/utils'
import { BanIcon, CheckIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { moduleColour } from '#/components/modules-settings'
import { useModules } from '#/lib/modules'
import { CAPABILITIES } from './capabilities'

const ROW = 'flex min-h-12 items-center gap-3 px-3 py-1.5'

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

/**
 * « Ce que Claude peut faire » (#1054; the owner wanted words he reads at
 * once): one row per part of Capi an assistant reaches, saying what it does
 * there, in its module's colour (Réglages › Modules), greyed with « Coupé »
 * while the module is off; then its two rules, each a full short line.
 */
export function CapabilityGrid() {
  const isOn = useModules()
  return (
    <section className="space-y-2" aria-labelledby="claude-can-do">
      <h2
        id="claude-can-do"
        className="text-muted-foreground px-1 text-sm font-medium"
      >
        Ce que Claude peut faire
      </h2>
      <ul className="glass-card rounded-card py-1.5">
        {CAPABILITIES.map(({ key, does, icon, module }) => {
          const on = module === undefined || isOn(module)
          return (
            <li
              key={key}
              data-testid={`capability-${key}`}
              data-on={on}
              className={ROW}
            >
              <Tinted
                icon={icon}
                colour={
                  !on
                    ? undefined
                    : module
                      ? moduleColour(module)
                      : 'var(--primary)'
                }
              />
              <span
                className={cn(
                  'min-w-0 flex-1 text-[15px] font-medium',
                  !on && 'text-muted-foreground',
                )}
              >
                {does}
              </span>
              {!on && (
                <span className="bg-muted text-muted-foreground shrink-0 rounded-full px-2.5 py-0.5 text-[13px]">
                  Coupé
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <ul aria-label="Ses règles" className="glass-card rounded-card py-1.5">
        <li className={ROW}>
          <Tinted icon={CheckIcon} colour="var(--success)" />
          <span className="text-[15px] font-medium">
            Vous demande avant de modifier
          </span>
        </li>
        <li className={ROW}>
          <Tinted icon={BanIcon} colour="var(--destructive)" />
          <span className="text-[15px] font-medium">
            Ne supprime jamais rien
          </span>
        </li>
      </ul>
    </section>
  )
}
