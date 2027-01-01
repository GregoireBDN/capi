import { IconDisc, ItemRow } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { BanIcon, CheckIcon, ShieldCheckIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { moduleTone } from '@capi/shared/module-settings'
import { BLOCK_COLORS } from '#/components/settings'
import { useModules } from '#/lib/modules'
import { ASSISTANT_RULES } from '@capi/shared/access-labels'
import { CAPABILITY_ICONS } from './capabilities'
import {
  CAPABILITY_PANELS,
  reachedCapabilities,
} from '@capi/shared/assistant-capabilities'
import type { Capability } from '@capi/shared/assistant-capabilities'
import { DETAIL_ROW, DetailTile, DetailWord } from './DetailRow'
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

const colourOf = (capability: Capability) =>
  capability.module
    ? BLOCK_COLORS[moduleTone(capability.module)]
    : 'var(--primary)'

/** Every part an assistant can reach, all modules counted. */
const ALL_PARTS = CAPABILITY_PANELS.flatMap((panel) => panel.items)

/** The two rules every assistant keeps, as two pills: no sentence. */
function RulePills() {
  return (
    <ul aria-label="Ses règles" className="flex flex-wrap gap-2">
      <li className="bg-success/12 inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium">
        <CheckIcon aria-hidden className="text-success size-4" />
        {ASSISTANT_RULES.asks}
      </li>
      <li className="bg-destructive/10 inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium">
        <BanIcon aria-hidden className="text-destructive size-4" />
        {ASSISTANT_RULES.neverDeletes}
      </li>
    </ul>
  )
}

/** One thing an assistant reaches: its icon over a word or two. */
function Tile({
  capability,
  off,
  chosen,
  onChoose,
}: {
  capability: Capability
  off: boolean
  chosen: boolean
  onChoose: () => void
}) {
  return (
    <li>
      <button
        type="button"
        data-testid={`capability-${capability.key}`}
        data-on={!off}
        aria-pressed={chosen}
        aria-label={`${capability.does}${off ? ', module coupé' : ''}`}
        onClick={onChoose}
        className={cn(
          'card-surface rounded-card focus-visible:ring-ring/50 flex min-h-[5.2rem] w-full flex-col items-center justify-center gap-1.5 p-2 outline-none max-[359px]:p-1 focus-visible:ring-[3px]',
          chosen && 'ring-primary ring-2',
        )}
      >
        <Tinted
          icon={CAPABILITY_ICONS[capability.key]}
          colour={off ? undefined : colourOf(capability)}
        />
        <span
          className={cn(
            'text-center text-[12px] leading-tight font-medium [overflow-wrap:normal] max-[359px]:text-[11px]',
            off && 'text-muted-foreground',
          )}
        >
          {capability.short}
        </span>
      </button>
    </li>
  )
}

/**
 * « Ce qu’il peut faire » (#1290, the owner's tiles), a row of the page's
 * last card: how many parts of Capi an assistant reaches with the modules
 * on. Its panel holds the two rules as pills, then one tile per part, greyed
 * when its module is off; a tap says how and gives something to ask.
 */
export function AssistantCapabilities() {
  const isOn = useModules()
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState<string | null>(null)
  const off = (capability: Capability) =>
    capability.module !== undefined && !isOn(capability.module)
  const reached = reachedCapabilities(isOn)
  const shown = ALL_PARTS.find((part) => part.key === chosen)
  return (
    <>
      <ItemRow
        leading={<DetailTile icon={ShieldCheckIcon} />}
        title="Ce qu’il peut faire"
        trailing={<DetailWord>{reached}</DetailWord>}
        className={DETAIL_ROW}
        onClick={() => setOpen(true)}
      />
      <StepDialog
        open={open}
        onOpenChange={setOpen}
        label="Ce que l’assistant peut faire"
        description={`${reached} parties de Capi`}
        title="Ce qu’il peut faire"
      >
        <div className="space-y-4">
          <RulePills />
          <p
            aria-live="polite"
            className="text-muted-foreground min-h-10 text-center text-[14px]"
          >
            {shown ? (
              off(shown) ? (
                'Module coupé'
              ) : (
                <>
                  {shown.detail}
                  <span className="text-foreground/80 block italic">
                    {shown.ask}
                  </span>
                </>
              )
            ) : (
              'Touchez une case pour un exemple'
            )}
          </p>
          <ul aria-label="Parties de Capi" className="grid grid-cols-3 gap-2">
            {ALL_PARTS.map((capability) => (
              <Tile
                key={capability.key}
                capability={capability}
                off={off(capability)}
                chosen={capability.key === chosen}
                onChoose={() => setChosen(capability.key)}
              />
            ))}
          </ul>
        </div>
      </StepDialog>
    </>
  )
}
