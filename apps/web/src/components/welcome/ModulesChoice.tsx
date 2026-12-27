import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { CheckIcon } from 'lucide-react'
import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { MODULES, modulesOf } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { needLabel, offeredNeeds, tickedNeeds } from '@capi/shared/welcome'
import type { WelcomeSummary } from '@capi/shared/welcome'
import { useState } from 'react'
import { toast } from 'sonner'
import { modulesControllerChoose } from '#/api'
import { ModulePicture, moduleColour } from '#/components/modules-settings'
import { forgetModules } from '#/lib/module-guard'
import { useModuleStates } from '#/lib/modules'

const SAVE_ERROR = 'Les modules n’ont pas pu être enregistrés. Réessayez.'

/**
 * One module to tick: its picture in its section's colour and the need it
 * answers, on one line; chosen, the pill takes a deeper wash of that
 * colour than its picture's, and a check disc at its right end.
 */
function ModulePill({
  id,
  label,
  on,
  onFlip,
}: {
  id: ModuleId
  /** The need it answers, or what Capi found for it. */
  label: string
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
        'welcome-card flex min-h-14 w-full items-center gap-3 rounded-full py-2 pr-4 pl-2.5 text-left max-[359px]:pr-2 max-[359px]:pl-1.5 text-sm font-medium transition max-[359px]:gap-1.5 max-[359px]:text-[0.8rem]',
        !on && 'card-surface text-muted-foreground',
      )}
    >
      <ModulePicture
        id={id}
        className={cn(
          'h-[30px] w-[44px] rounded-full max-[359px]:size-[26px]',
          on && 'ring-card ring-2',
        )}
      />
      <span className="cap-trim min-w-0 flex-1 whitespace-nowrap">{label}</span>
      {on && (
        <span
          aria-hidden
          style={{ background: colour }}
          className="grid size-5 shrink-0 place-items-center rounded-full text-white [&_svg]:size-3"
        >
          <CheckIcon strokeWidth={3.5} />
        </span>
      )}
    </button>
  )
}

/**
 * 4. « On garde quoi ? » on the welcome (#985 the owner's « A · Pastilles »,
 * #1536): one full-width pill per module without a parent (one width for
 * all, one line, always in colour: his asks), what Capi found first and
 * named by it (« 6 abonnements trouvés »), ticked when it is on or was
 * found, saved at once by « C’est parti ». A switch hides, never deletes
 * (ADR 0013 § 1); everything changes later in Réglages › Modules.
 */
export function ModulesChoice({
  summary,
  onDone,
}: {
  /** « Ton mois », when a statement was read: what it found is ticked. */
  summary?: WelcomeSummary
  onDone: () => void
}) {
  const loaded = useModuleStates()
  const router = useRouter()
  const suggested = summary?.suggested ?? []
  const [chosen, setChosen] = useState<ReadonlySet<ModuleId>>(() =>
    tickedNeeds(
      (id) =>
        loaded?.find((state) => state.id === id)?.enabled ??
        MODULES[id].defaultOn,
      suggested,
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
      forgetModules()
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
      <div className="space-y-2">
        {offeredNeeds(suggested).map((id) => (
          <ModulePill
            key={id}
            id={id}
            label={needLabel(id, summary)}
            on={chosen.has(id)}
            onFlip={() => flip(id)}
          />
        ))}
      </div>
      <Button
        size="lg"
        fullWidth
        className="mt-auto sm:mt-0"
        loading={save.isPending}
        onClick={() => save.mutate()}
      >
        C’est parti
      </Button>
    </>
  )
}
