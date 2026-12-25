import { keptSince } from '@capi/shared/offline-figures'

/** « à 8:31 » beside what it dates: when the phone last read it (#1295). */
export function KeptSince({ at }: { at: number }) {
  return (
    <span className="text-primary text-[0.75rem] font-semibold whitespace-nowrap">
      {keptSince(at)}
    </span>
  )
}
