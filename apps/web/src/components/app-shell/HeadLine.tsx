import type { ReactNode } from 'react'
import { HIDDEN_AMOUNT } from '@capi/ui/lib/discreet'

/**
 * The small line under the folded title, on a phone, when it is not the
 * page's own description: the figure's name (« Liquidités ») or the day
 * being read. Drawn by `globals.css`; out of the readers' way,
 * the page says it itself.
 */
export function HeadWords({ words }: { words: string | null }) {
  if (!words) return null
  return (
    <p aria-hidden data-head-words className="text-primary font-semibold">
      {words}
    </p>
  )
}

/**
 * The page's own field, small, in place of the folded title on a phone once
 * the page's is under the header (the dashboard's « Demander à Capi », the
 * owner, 2026-12-31). Until then neither seen nor reached (`globals.css`).
 */
export function HeadField({ children }: { children: ReactNode }) {
  if (!children) return null
  return <div data-head-field>{children}</div>
}

/**
 * The page's figure in its folded header, on a phone (« Le chiffre te
 * suit », #1838), beside the eye.
 */
export function HeadAmount({ value }: { value: string | null }) {
  if (value === null) return null
  return (
    <span aria-hidden data-head-amount className="font-figure">
      {/* The hidden amount's glyph lives in the regular sans only. */}
      {value.includes(HIDDEN_AMOUNT) ? (
        <span className="font-sans">{value}</span>
      ) : (
        value
      )}
    </span>
  )
}
