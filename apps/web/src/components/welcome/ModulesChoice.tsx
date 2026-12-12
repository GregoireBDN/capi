import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { CheckIcon } from 'lucide-react'
import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { MODULES, MODULE_GROUPS, MODULE_IDS } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { useState } from 'react'
import { toast } from 'sonner'
import { modulesControllerChoose } from '#/api'
import { ModulePicture, moduleColour } from '#/components/modules-settings'
import { useModuleStates } from '#/lib/modules'

const SAVE_ERROR = 'Les modules n’ont pas pu être enregistrés. Réessayez.'

/** The modules offered: every one without a parent, in Réglages' order. */
const OFFERED: readonly ModuleId[] = MODULE_GROUPS.flatMap(
  (group) => group.modules,
)

/**
 * What choosing `offered` switches on: each with the modules under it
 * (Placements brings PEA, Assurance vie…), fine-tuned later in Réglages.
 */
export function modulesOf(offered: ReadonlySet<ModuleId>): ModuleId[] {
  return MODULE_IDS.filter((id) => offered.has(MODULES[id].dependsOn[0] ?? id))
}

/**
 * One module to tick: its picture in its section's colour and the need it
 * answers, on one line; chosen, the pill takes a deeper wash of that
 * colour than its picture's, and a check disc astride its right edge.
 */
function ModulePill({
  id,
  on,
  onFlip,
}: {
  id: ModuleId
  on: boolean
  onFlip: () => void
}) {
  const colour = moduleColour(id)
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onFlip}
      style={
        on
          ? {
              background: `color-mix(in oklab, ${colour} 30%, var(--card))`,
              boxShadow: `inset 0 0 0 2px ${colour}`,
            }
          : undefined
      }
      className={cn(
        'relative flex min-h-14 w-full items-center gap-3 rounded-full py-2 pr-6 pl-2.5 text-left max-[359px]:pr-5 max-[359px]:pl-2 text-sm font-medium transition max-[359px]:gap-1.5 max-[359px]:text-[0.84rem]',
        !on && 'glass-card text-muted-foreground',
      )}
    >
      <ModulePicture
        id={id}
        className={cn(
          'h-[30px] w-[44px] rounded-full max-[359px]:w-[30px]',
          on && 'ring-card ring-2',
        )}
      />
      <span className="cap-trim min-w-0 flex-1 whitespace-nowrap">
        {MODULES[id].need}
      </span>
      {on && (
        <span
          aria-hidden
          style={{ background: colour }}
          className="ring-background absolute top-1/2 -right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded-full text-white ring-2 [&_svg]:size-3"
        >
          <CheckIcon strokeWidth={3.5} />
        </span>
      )}
    </button>
  )
}

/**
 * « De quoi as-tu besoin ? » on the welcome screen (#985, the owner's
 * « A · Pastilles »): one full-width pill per module under its section (one width for all, one
 * line, always in colour: his asks), named by the need it answers, ticked at its current state (a
 * new user's defaults), saved at once by « Continuer ». A switch hides,
 * never deletes (ADR 0013 § 1); everything changes later in Réglages ›
 * Modules.
 */
export function ModulesChoice({ onDone }: { onDone: () => void }) {
  const loaded = useModuleStates()
  const router = useRouter()
  const [chosen, setChosen] = useState<ReadonlySet<ModuleId>>(
    () =>
      new Set(
        OFFERED.filter(
          (id) =>
            loaded?.find((state) => state.id === id)?.enabled ??
            MODULES[id].defaultOn,
        ),
      ),
  )

  const save = useMutation({
    mutationFn: async () =>
      (
        await modulesControllerChoose({
          body: { enabled: modulesOf(chosen) },
          throwOnError: true,
        })
      ).data,
    onSuccess: async () => {
      // Navigation, dashboard and guards read the new states.
      await router.invalidate()
      onDone()
    },
    onError: () => toast.error(SAVE_ERROR),
  })

  const flip = (id: ModuleId) =>
    setChosen((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <>
      <div className="space-y-5">
        {MODULE_GROUPS.map((group) => (
          <section
            key={group.label}
            aria-label={group.label}
            className="space-y-2"
          >
            <h2 className="text-muted-foreground px-3 text-sm font-medium">
              {group.label}
            </h2>
            {group.modules.map((id) => (
              <ModulePill
                key={id}
                id={id}
                on={chosen.has(id)}
                onFlip={() => flip(id)}
              />
            ))}
          </section>
        ))}
      </div>
      <p className="text-muted-foreground text-center text-xs">
        Tout se change dans Réglages.
      </p>
      <Button
        size="lg"
        fullWidth
        loading={save.isPending}
        onClick={() => save.mutate()}
      >
        Continuer
      </Button>
    </>
  )
}
