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
import { ModulePicture } from './ModulePicture'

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
 * at once. A child sits in a hollow under its parent, greyed and locked
 * while the parent is off (ADR 0013 § 4).
 */
function ModuleRow({
  id,
  on,
  locked,
  child,
  onSwitch,
}: {
  id: ModuleId
  on: boolean
  locked?: boolean
  child?: boolean
  onSwitch: (on: boolean) => void
}) {
  const labelId = useId()
  const { label, explainer } = MODULES[id]
  return (
    <div
      className={cn(
        'flex items-center gap-3 p-3 text-sm transition-opacity max-[359px]:gap-2',
        locked && 'opacity-45',
      )}
    >
      <ModulePicture
        id={id}
        className={cn(
          child
            ? 'h-[30px] w-[44px] max-[359px]:hidden'
            : 'h-[36px] w-[52px] max-[359px]:h-[28px] max-[359px]:w-[40px]',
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
        disabled={locked}
        onCheckedChange={onSwitch}
      />
    </div>
  )
}

function ChildTile({
  id,
  on,
  locked,
  onSwitch,
}: {
  id: ModuleId
  on: boolean
  locked: boolean
  onSwitch: (on: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={locked}
      onClick={() => onSwitch(!on)}
      className={cn(
        'relative flex min-w-0 flex-col items-start gap-1.5 rounded-2xl p-2.5 text-left text-sm transition-colors',
        on
          ? 'bg-primary/12 font-medium'
          : 'bg-glass-fill text-muted-foreground',
        locked && 'opacity-45',
      )}
    >
      <ModulePicture
        id={id}
        className={cn('h-[26px] w-[38px] shrink-0', !on && 'grayscale')}
      />
      <span className="line-clamp-2 block w-full leading-tight break-normal hyphens-none">
        {MODULES[id].label}
      </span>
      <span
        aria-hidden
        className={cn(
          'absolute top-2.5 right-2.5 flex size-[20px] items-center justify-center rounded-full',
          on
            ? 'bg-primary text-primary-foreground'
            : 'border-muted-foreground/40 border-[1.5px]',
        )}
      >
        {on && <CheckIcon strokeWidth={3} className="size-[12px]" />}
      </span>
    </button>
  )
}

function ModuleItem({
  id,
  v,
  states,
  highlight,
  onSwitch,
}: {
  id: ModuleId
  v: string
  states: ModuleStates
  highlight?: ModuleId
  onSwitch: (id: ModuleId, on: boolean) => void
}) {
  const kids = childrenOf(id)
  const ring = (m: ModuleId) => highlight === m && 'ring-primary/60 ring-2'
  const parentRow = (
    <ModuleRow id={id} on={states[id]} onSwitch={(on) => onSwitch(id, on)} />
  )
  const childRow = (child: ModuleId) => (
    <ModuleRow
      id={child}
      child
      on={states[child]}
      locked={!states[id]}
      onSwitch={(on) => onSwitch(child, on)}
    />
  )
  if (v === 'C' && kids.length > 0)
    return (
      <li id={`module-${id}`} className="scroll-mt-24 space-y-2">
        <div
          className={cn('glass-card rounded-card overflow-hidden', ring(id))}
        >
          {parentRow}
        </div>
        {kids.map((child) => (
          <div
            key={child}
            id={`module-${child}`}
            className={cn(
              'glass-card rounded-card ml-8 overflow-hidden max-[359px]:ml-5',
              ring(child),
            )}
          >
            {childRow(child)}
          </div>
        ))}
      </li>
    )
  return (
    <li
      id={`module-${id}`}
      className={cn(
        'glass-card rounded-card scroll-mt-24 overflow-hidden',
        ring(id),
      )}
    >
      {parentRow}
      {v === 'D' && kids.length > 0 && (
        <div className="grid grid-cols-2 gap-2 px-3 pb-3">
          {kids.map((child) => (
            <ChildTile
              key={child}
              id={child}
              on={states[child]}
              locked={!states[id]}
              onSwitch={(on) => onSwitch(child, on)}
            />
          ))}
        </div>
      )}
      {v === 'B' && kids.length > 0 && (
        <div className="relative pb-1">
          <span
            aria-hidden
            className="bg-foreground/15 absolute top-0 bottom-[2.1rem] left-[2.2rem] w-[2px] rounded-full max-[359px]:left-[1.6rem]"
          />
          {kids.map((child) => (
            <div
              key={child}
              id={`module-${child}`}
              className={cn('relative pl-12 max-[359px]:pl-9', ring(child))}
            >
              <span
                aria-hidden
                className="bg-foreground/15 absolute top-1/2 left-[2.2rem] h-[2px] w-[0.55rem] rounded-full max-[359px]:left-[1.6rem]"
              />
              {childRow(child)}
            </div>
          ))}
        </div>
      )}
      {(v === 'A' || v === 'C') &&
        kids.map((child) => (
          <div
            key={child}
            id={`module-${child}`}
            className={cn('pr-1 pl-9 max-[359px]:pl-6', ring(child))}
          >
            {childRow(child)}
          </div>
        ))}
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
  // PROTO #1097 (not to merge): ?v=A|B|C|D picks how children show.
  const [v, setV] = useState('A')
  useEffect(() => {
    setV(new URLSearchParams(window.location.search).get('v') ?? 'A')
  }, [])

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
                  v={v}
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
