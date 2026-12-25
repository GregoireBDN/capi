import { IconDisc, ItemRow } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { BanIcon, CheckIcon, EyeIcon, ShieldCheckIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { moduleColour } from '#/components/modules-settings'
import { useModules } from '#/lib/modules'
import { CAPABILITY_ICONS } from './capabilities'
import { CAPABILITY_PANELS } from '@capi/shared/assistant-capabilities'
import type { Capability } from '@capi/shared/assistant-capabilities'
import { StepDialog } from './StepDialog'

/** An icon on its colour's tint (greyed when `colour` is absent). */
function Tinted({ icon: Icon, colour }: { icon: LucideIcon; colour?: string }) {
  return (
    <IconDisc
      color={colour}
      tone="tint"
      shape="tile"
      size="lg"
      className={cn(!colour && 'text-muted-foreground/60')}
    >
      <Icon />
    </IconDisc>
  )
}

/** A sheet's row: what it does, how, and something to ask it. */
function CapabilityLine({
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
      className="flex items-start gap-3 py-2"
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

const colourOf = (capability: Capability) =>
  capability.module ? moduleColour(capability.module) : 'var(--primary)'

/** Every part an assistant can reach, all modules counted. */
const ALL_PARTS = CAPABILITY_PANELS.flatMap((panel) => panel.items)

/**
 * « Ses règles » (#1054), a row of « En détail »: ✓ and ⊘ under its name;
 * its sheet says them in words.
 */
export function AssistantRules() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <ItemRow
        leading={<Tinted icon={ShieldCheckIcon} colour="var(--chart-3)" />}
        title="Ses règles"
        subtitle={
          <span className="inline-flex items-center gap-1.5">
            <CheckIcon aria-hidden className="text-success size-4" />
            <BanIcon aria-hidden className="text-destructive size-4" />
            Demande avant
          </span>
        }
        onClick={() => setOpen(true)}
      />
      <StepDialog
        open={open}
        onOpenChange={setOpen}
        label="Les règles des assistants"
        description="Pour tous les assistants connectés."
        title="Ses règles"
      >
        <ul>
          <CapabilityLine
            icon={CheckIcon}
            colour="var(--success)"
            title="Vous demande avant de modifier"
            detail="Il montre d’abord un aperçu ; rien ne change sans votre oui."
          />
          <CapabilityLine
            icon={BanIcon}
            colour="var(--destructive)"
            title="Ne supprime jamais rien"
            detail="Ni opération, ni compte, ni accès, ni votre connexion."
          />
        </ul>
      </StepDialog>
    </>
  )
}

/**
 * « Ce qu’il peut voir » (#1054, any assistant since #1055), a row of « En
 * détail »: how many parts of Capi it reaches with the modules on; its sheet
 * lists them by theme (« L’essentiel », then the sections of Réglages ›
 * Modules), each with what it does, how, and something to ask it, a
 * switched-off module's row greyed « Coupé ».
 */
export function AssistantCapabilities() {
  const isOn = useModules()
  const [open, setOpen] = useState(false)
  const on = (capability: Capability) =>
    capability.module === undefined || isOn(capability.module)
  const reached = ALL_PARTS.filter(on).length
  return (
    <>
      <ItemRow
        leading={<Tinted icon={EyeIcon} colour="var(--chart-1)" />}
        title="Ce qu’il peut voir"
        subtitle={`${reached} parties de Capi`}
        onClick={() => setOpen(true)}
      />
      <StepDialog
        open={open}
        onOpenChange={setOpen}
        label="Ce que l’assistant peut faire"
        description={`${reached} parties de Capi`}
        title="Ce qu’il peut voir"
      >
        <div className="space-y-4">
          {CAPABILITY_PANELS.map((panel) => (
            <section key={panel.label} aria-label={panel.label}>
              <h3 className="text-muted-foreground text-[13px] font-semibold">
                {panel.label}
              </h3>
              <ul>
                {panel.items.map((capability) => (
                  <CapabilityLine
                    key={capability.key}
                    testId={`capability-${capability.key}`}
                    icon={CAPABILITY_ICONS[capability.key]}
                    colour={colourOf(capability)}
                    title={capability.does}
                    detail={capability.detail}
                    ask={capability.ask}
                    off={!on(capability)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </StepDialog>
    </>
  )
}
