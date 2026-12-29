import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { statesOfModules } from '@capi/shared/module-settings'
import { dependentsOf, switchModule } from '@capi/shared/modules'
import type { ModuleId, ModuleStates } from '@capi/shared/modules'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { modulesControllerSwitch } from '#/api'
import { forgetModules } from '#/lib/module-guard'
import { useModuleStates } from '#/lib/modules'
import { toast } from '#/lib/toast'
import { ModuleOffDialog } from './ModuleOffDialog'

const SAVE_ERROR = 'Module pas changé, réessayez'

/**
 * The modules' states and their switch, saved at once: a switch hides or
 * shows, never deletes or recomputes (ADR 0013 § 1). Switching a module off
 * asks first when it takes others with it: `question` is that dialog.
 */
export function useModuleSwitch(): {
  states: ModuleStates | undefined
  onSwitch: (id: ModuleId, enabled: boolean) => void
  question: ReactNode
} {
  const loaded = useModuleStates()
  const router = useRouter()
  const [states, setStates] = useState(() => loaded && statesOfModules(loaded))
  const [asking, setAsking] = useState<ModuleId | null>(null)

  // The layout reads the modules again on each navigation.
  useEffect(() => {
    if (loaded) setStates(statesOfModules(loaded))
  }, [loaded])

  const save = useMutation({
    mutationFn: async ({ id, enabled }: { id: ModuleId; enabled: boolean }) =>
      (
        await modulesControllerSwitch({
          body: { id, enabled },
          throwOnError: true,
        })
      ).data,
    onMutate: ({ id, enabled }) => {
      const before = states
      setStates((current) => current && switchModule(current, id, enabled))
      return before
    },
    onSuccess: async (data) => {
      setStates(statesOfModules(data.modules))
      // Navigation, dashboard and guards read the new states.
      forgetModules()
      await router.invalidate()
    },
    onError: (_error, _body, before) => {
      toast.error(SAVE_ERROR)
      if (before) setStates(before)
    },
  })

  const takenWith = (id: ModuleId) =>
    dependentsOf(id).filter((other) => states?.[other])

  return {
    states: states ?? undefined,
    onSwitch: (id, enabled) => {
      if (!enabled && takenWith(id).length > 0) setAsking(id)
      else save.mutate({ id, enabled })
    },
    question: (
      <ModuleOffDialog
        module={asking}
        taken={asking ? takenWith(asking) : []}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          if (asking) save.mutate({ id: asking, enabled: false })
          setAsking(null)
        }}
      />
    ),
  }
}
