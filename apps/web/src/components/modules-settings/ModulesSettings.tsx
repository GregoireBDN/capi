import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { Switch } from '@capi/ui'
import { CheckIcon } from 'lucide-react'
import { cn } from '@capi/ui/lib/utils'
import {
  MODULES,
  MODULE_GROUPS,
  MODULE_IDS,
  dependentsOf,
  moduleStates,
  switchModule,
} from '@capi/shared/modules'
import type { ModuleId, ModuleStates } from '@capi/shared/modules'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import { modulesControllerSwitch } from '#/api'
import type { ModuleStateDto } from '#/api/types.gen'
import { useModuleStates } from '#/lib/modules'
import { ModuleOffDialog } from './ModuleOffDialog'
import { ModulePicture, colourOf } from './ModulePicture'

const SAVE_ERROR = 'Le module n’a pas pu être changé. Réessayez.'

/** A module's parent on the screen: the first module it depends on. */
function parentOf(id: ModuleId): ModuleId | undefined {
  return MODULES[id].dependsOn[0]
}

const childrenOf = (id: ModuleId) =>
  MODULE_IDS.filter((other) => parentOf(other) === id)

function statesOf(modules: readonly ModuleStateDto[]): ModuleStates {
  return moduleStates(
    Object.fromEntries(modules.map((state) => [state.id, state.enabled])),
  )
}

/**
 * One module: its picture, its name, its few words and its switch, saved
 * at once. A sub-module is a `ChildTile` under it (ADR 0013 § 4).
 */
function ModuleRow({
  id,
  on,
  onSwitch,
}: {
  id: ModuleId
  on: boolean
  onSwitch: (on: boolean) => void
}) {
  const labelId = useId()
  const { label, explainer } = MODULES[id]
  return (
    <div className="flex items-center gap-3 p-3 text-sm max-[359px]:gap-2">
      <ModulePicture
        id={id}
        className={cn(
          'h-[36px] w-[52px] max-[359px]:h-[28px] max-[359px]:w-[40px]',
          !on && 'grayscale-[60%]',
        )}
      />
      <span id={labelId} className="min-w-0 flex-1">
        <span className="block truncate font-medium">{label}</span>
        <span className="text-muted-foreground block text-xs text-pretty">
          {explainer}
        </span>
      </span>
      <Switch
        aria-labelledby={labelId}
        checked={on}
        onCheckedChange={onSwitch}
      />
    </div>
  )
}

// PROTO #1097 colours (not to merge): ?c=A|B|C.
function useTileProto(): string {
  const [c, setC] = useState('A')
  useEffect(() => {
    setC(new URLSearchParams(window.location.search).get('c') ?? 'A')
  }, [])
  return c
}

/** A sub-module as a tile: its picture, its name, a check when on. */
function ChildTile({
  id,
  on,
  locked,
  highlighted,
  onSwitch,
}: {
  id: ModuleId
  on: boolean
  locked: boolean
  highlighted: boolean
  onSwitch: (on: boolean) => void
}) {
  const c = useTileProto()
  const colour = colourOf(id)
  // A · Section: the section's colour as the tile's tint and the check.
  // B · Bleu plein: a solid primary tile, white text and check.
  // C · Neutre: a flat grey tile either way; the badge and check carry it.
  const tile =
    c === 'B'
      ? on
        ? { background: 'var(--primary)', color: 'var(--primary-foreground)' }
        : undefined
      : c === 'A' && on
        ? { background: `color-mix(in oklab, ${colour} 18%, var(--card))` }
        : undefined
  const check =
    c === 'B'
      ? { background: 'var(--card)', color: 'var(--primary)' }
      : c === 'A'
        ? { background: colour, color: 'var(--card)' }
        : { background: 'var(--primary)', color: 'var(--primary-foreground)' }
  return (
    <button
      id={`module-${id}`}
      type="button"
      role="switch"
      aria-checked={on}
      disabled={locked}
      onClick={() => onSwitch(!on)}
      style={tile}
      className={cn(
        'flex min-h-12 w-full min-w-0 items-center gap-3 rounded-2xl px-3 text-left text-sm transition-colors',
        on ? 'font-medium' : 'text-muted-foreground',
        !tile && 'bg-glass-fill',
        locked && 'opacity-45',
        highlighted && 'ring-primary/60 ring-2',
      )}
    >
      <ModulePicture
        id={id}
        plate={on ? 'var(--card)' : undefined}
        className={cn(
          'h-[26px] w-[38px] shrink-0 max-[359px]:hidden',
          on ? 'shadow-glass-sm' : 'opacity-70 grayscale',
        )}
      />
      <span className="min-w-0 flex-1 truncate">{MODULES[id].label}</span>
      <span
        aria-hidden
        style={on ? check : undefined}
        className={cn(
          'flex size-[24px] shrink-0 items-center justify-center rounded-full',
          !on && 'border-muted-foreground/40 border-2',
        )}
      >
        {on && <CheckIcon strokeWidth={3.5} className="size-[13px]" />}
      </span>
    </button>
  )
}

/**
 * A module's card: its row, then its sub-modules as full-width tiles, one
 * per line, name only (the owner's « D · Tuiles » in one column, #1097,
 * 2026-12-18), greyed and locked while the
 * parent is off.
 */
function ModuleItem({
  id,
  states,
  highlight,
  onSwitch,
}: {
  id: ModuleId
  states: ModuleStates
  highlight?: ModuleId
  onSwitch: (id: ModuleId, on: boolean) => void
}) {
  const kids = childrenOf(id)
  return (
    <li
      id={`module-${id}`}
      className={cn(
        'glass-card rounded-card scroll-mt-24 overflow-hidden',
        highlight === id && 'ring-primary/60 ring-2',
      )}
    >
      <ModuleRow id={id} on={states[id]} onSwitch={(on) => onSwitch(id, on)} />
      {kids.length > 0 && (
        <div className="space-y-2 px-3 pb-3">
          {kids.map((child) => (
            <ChildTile
              key={child}
              id={child}
              on={states[child]}
              locked={!states[id]}
              highlighted={highlight === child}
              onSwitch={(on) => onSwitch(child, on)}
            />
          ))}
        </div>
      )}
    </li>
  )
}

/**
 * Réglages › Modules (#981, the owner's « B · Vignette »): one card per
 * module, a module that depends on another nested under it. A switch hides
 * or shows, never deletes or recomputes (ADR 0013 § 1); switching a parent
 * off asks first when it takes children with it. `highlight` is the module
 * whose page sent the user here (a switched-off page, ADR 0013 § 5).
 */
export function ModulesSettings({ highlight }: { highlight?: ModuleId }) {
  const loaded = useModuleStates()
  const router = useRouter()
  const [states, setStates] = useState(() => loaded && statesOf(loaded))
  const [asking, setAsking] = useState<ModuleId | null>(null)

  // The layout reads the modules again on each navigation.
  useEffect(() => {
    if (loaded) setStates(statesOf(loaded))
  }, [loaded])

  useEffect(() => {
    if (highlight)
      document
        .getElementById(`module-${highlight}`)
        ?.scrollIntoView({ block: 'center' })
  }, [highlight])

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
      setStates(statesOf(data.modules))
      // Navigation, dashboard and guards read the new states.
      await router.invalidate()
    },
    onError: (_error, _body, before) => {
      toast.error(SAVE_ERROR)
      if (before) setStates(before)
    },
  })

  if (!states) {
    return (
      <p className="text-muted-foreground text-sm">
        Les modules n’ont pas pu être lus. Réessayez plus tard.
      </p>
    )
  }

  const takenWith = (id: ModuleId) =>
    dependentsOf(id).filter((other) => states[other])

  const onSwitch = (id: ModuleId, enabled: boolean) => {
    if (!enabled && takenWith(id).length > 0) setAsking(id)
    else save.mutate({ id, enabled })
  }

  return (
    <>
      <div className="space-y-7">
        {MODULE_GROUPS.map((group) => (
          <section
            key={group.label}
            aria-label={group.label}
            className="space-y-2"
          >
            <h2 className="text-muted-foreground px-3 text-sm font-medium">
              {group.label}
            </h2>
            <ul className="space-y-3">
              {group.modules.map((id) => (
                <ModuleItem
                  key={id}
                  id={id}
                  states={states}
                  highlight={highlight}
                  onSwitch={onSwitch}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>

      <ModuleOffDialog
        module={asking}
        taken={asking ? takenWith(asking) : []}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          if (asking) save.mutate({ id: asking, enabled: false })
          setAsking(null)
        }}
      />
    </>
  )
}
