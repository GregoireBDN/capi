import type { ReactNode } from 'react'
import { StateDisc } from '#/components/shared'
import type { DiscState } from '#/components/shared'

/**
 * One way through: its disc, its name with a few words under it saying what
 * it is (the owner, 2026-12-25: the discs alone were not clear), its state
 * as a small disc (a tick, a « + » to add, a count); a tap when it acts.
 */
export function Way({
  icon,
  colour,
  label,
  hint,
  state,
  loading,
  onClick,
}: {
  icon: ReactNode
  colour: string
  label: string
  hint: string
  state: DiscState
  loading?: boolean
  onClick?: () => void
}) {
  const body = (
    <>
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full text-white"
        style={{ background: colour }}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{label}</span>
        <span className="text-muted-foreground block text-[13px] leading-snug">
          {hint}
        </span>
      </span>
      <StateDisc state={state} loading={loading} />
    </>
  )
  return (
    <li>
      {onClick ? (
        <button
          type="button"
          disabled={loading}
          onClick={onClick}
          className="hover:bg-muted focus-visible:ring-ring/50 rounded-control flex min-h-12 w-full items-center gap-2.5 px-1 py-1.5 text-left outline-none focus-visible:ring-[3px]"
        >
          {body}
        </button>
      ) : (
        <div className="flex min-h-12 items-center gap-2.5 px-1 py-1.5">
          {body}
        </div>
      )}
    </li>
  )
}
