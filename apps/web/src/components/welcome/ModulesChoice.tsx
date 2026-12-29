import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { Button } from '@capi/ui'
import { MODULE_GLYPHS } from '@capi/shared/module-settings'
import { MODULES, modulesOf } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { needLabel, offeredNeeds, tickedNeeds } from '@capi/shared/welcome'
import type { WelcomeSummary } from '@capi/shared/welcome'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import { modulesControllerChoose } from '#/api'
import { SettingsTile } from '#/components/settings'
import { forgetModules } from '#/lib/module-guard'
import { useModuleStates } from '#/lib/modules'
import { PickRow, PickRows, PickTick } from './parts'

const SAVE_ERROR = 'Modules pas enregistrés, réessayez'

/**
 * 4. « On garde quoi ? » on the welcome (#985 the owner's « A · Pastilles »,
 * #1536; « Lignes blanches », his choice of 2026-12-28: the colours of
 * every section « ne donnent pas envie »): one white card, one module
 * without a parent a line, in the one blue once kept, what Capi found first
 * and named by it (« 6 abonnements trouvés »), ticked when it is on or was
 * found, saved at once by « C’est parti ». A switch hides, never deletes
 * (ADR 0013 § 1); everything changes later in Réglages › Modules.
 */
export function ModulesChoice({
  summary,
  last = true,
  onDone,
}: {
  /** The welcome's last screen; else its key reads « Continuer ». */
  last?: boolean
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
      <PickRows>
        {offeredNeeds(suggested).map((id) => {
          const on = chosen.has(id)
          return (
            <PickRow
              key={id}
              label={needLabel(id, summary)}
              pressed={on}
              leading={
                <SettingsTile
                  glyph={MODULE_GLYPHS[id]}
                  tone="blue"
                  off={!on}
                  className="size-[30px] [&_svg]:size-[18px] max-[359px]:size-[26px]"
                />
              }
              trailing={<PickTick on={on} />}
              onSelect={() => flip(id)}
            />
          )
        })}
      </PickRows>
      <Button
        size="lg"
        fullWidth
        // Always in reach, whatever the length of the list.
        className="sticky bottom-2 mt-auto sm:static sm:mt-0"
        loading={save.isPending}
        onClick={() => save.mutate()}
      >
        {last ? 'C’est parti' : 'Continuer'}
      </Button>
    </>
  )
}
