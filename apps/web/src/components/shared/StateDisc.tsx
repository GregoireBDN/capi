import { CheckIcon, MinusIcon, PlusIcon } from 'lucide-react'

export type DiscState =
  | { kind: 'on' | 'add' | 'none' | 'warn'; label: string }
  | { kind: 'count'; count: number; label: string }

const BASE =
  'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums [&_svg]:size-4'

/**
 * A setting's state as a small disc instead of words (#566, then the
 * Sécurité redo): a tick, a « + » to add, a count, a « ! » to act on, a
 * dash. Its words are its accessible name only.
 */
export function StateDisc({
  state,
  loading,
}: {
  state: DiscState
  loading?: boolean
}) {
  if (loading)
    return (
      <span className={`${BASE} text-muted-foreground`} aria-label="…">
        …
      </span>
    )
  switch (state.kind) {
    case 'on':
      return (
        <span
          role="img"
          aria-label={state.label}
          className={`${BASE} bg-emerald-500/15 text-emerald-600 dark:text-emerald-400`}
        >
          <CheckIcon aria-hidden />
        </span>
      )
    case 'add':
      return (
        <span
          role="img"
          aria-label={state.label}
          className={`${BASE} bg-primary text-primary-foreground`}
        >
          <PlusIcon aria-hidden />
        </span>
      )
    case 'count':
      return (
        <span
          role="img"
          aria-label={state.label}
          className={`${BASE} bg-emerald-500/15 text-emerald-700 dark:text-emerald-300`}
        >
          {state.count}
        </span>
      )
    case 'warn':
      return (
        <span
          role="img"
          aria-label={state.label}
          className={`${BASE} bg-warning text-white`}
        >
          !
        </span>
      )
    case 'none':
      return (
        <span
          role="img"
          aria-label={state.label}
          className={`${BASE} bg-muted text-muted-foreground`}
        >
          <MinusIcon aria-hidden />
        </span>
      )
  }
}
