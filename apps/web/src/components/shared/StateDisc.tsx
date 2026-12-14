import { IconDisc } from '@capi/ui'
import { CheckIcon, MinusIcon, PlusIcon } from 'lucide-react'

export type DiscState =
  | { kind: 'on' | 'add' | 'none' | 'warn'; label: string }
  | { kind: 'count'; count: number; label: string }

/** Tints per state, from the theme's tokens. */
const TONES = {
  on: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  add: 'bg-primary text-primary-foreground',
  count: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  warn: 'bg-warning text-white',
  none: '',
} as const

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
      <IconDisc size="lg" label="…" className="bg-transparent">
        …
      </IconDisc>
    )
  return (
    <IconDisc size="lg" label={state.label} className={TONES[state.kind]}>
      {state.kind === 'on' && <CheckIcon aria-hidden />}
      {state.kind === 'add' && <PlusIcon aria-hidden />}
      {state.kind === 'count' && state.count}
      {state.kind === 'warn' && '!'}
      {state.kind === 'none' && <MinusIcon aria-hidden />}
    </IconDisc>
  )
}
