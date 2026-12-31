import { MODULE_GLYPHS, statesOfModules } from '@capi/shared/module-settings'
import { dependentsOf, MODULES, switchModule } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { QUESTIONS } from '@capi/shared/questions'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { modulesQuery } from '#/lib/queries'
import { toastFailed } from '#/ui/Toast'
import { switchModuleTo } from './queries'

/**
 * The modules' states and their switch, saved at once: a switch hides or
 * shows, never deletes or recomputes (ADR 0013 § 1). Switching a module off
 * asks first when it takes others with it, whose icons the window shows
 * (ADR 0013 § 4, #981; the owner: « plus visuel »).
 */
export function useModuleSwitch() {
  const modules = useQuery(modulesQuery)
  const loaded = modules.data?.modules
  const [states, setStates] = useState(() => loaded && statesOfModules(loaded))
  // Another device switches them too.
  useEffect(() => {
    if (loaded) setStates(statesOfModules(loaded))
  }, [loaded])

  const save = (id: ModuleId, enabled: boolean) => {
    if (!states) return
    const before = states
    setStates(switchModule(states, id, enabled))
    switchModuleTo(id, enabled).catch(() => {
      haptic.refused()
      toastFailed('Module pas changé, réessaie')
      setStates(before)
    })
  }
  const onSwitch = (id: ModuleId, enabled: boolean) => {
    const taken = enabled
      ? []
      : dependentsOf(id).filter((other) => states?.[other])
    if (taken.length === 0) return save(id, enabled)
    ask({
      question: QUESTIONS.moduleOff(MODULES[id].label),
      taken: {
        label: 'S’éteint aussi',
        parts: taken.map((other) => ({
          glyph: MODULE_GLYPHS[other],
          name: MODULES[other].label,
        })),
      },
      run: () => save(id, false),
    })
  }
  return { modules, states, onSwitch }
}
