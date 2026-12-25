import type { secondStepLines } from '@capi/shared/security'
import { cn } from '@capi/ui/lib/utils'
import { CheckIcon, PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'

type WayFacts = ReturnType<typeof secondStepLines>['email']

/** The key at the end of a way: what a tap does, written (« Ajouter »). */
function WayKey({ way, loading }: { way: WayFacts; loading?: boolean }) {
  if (!way.key)
    return (
      <span className="bg-primary/10 text-primary inline-flex h-[34px] shrink-0 items-center gap-1 rounded-full px-[12px] text-[14px] font-semibold max-[359px]:px-[10px]">
        <CheckIcon aria-hidden className="size-4" /> Actif
      </span>
    )
  return (
    <span
      className={cn(
        'inline-flex h-[34px] shrink-0 items-center gap-1 rounded-full px-[12px] text-[14px] font-semibold whitespace-nowrap max-[359px]:px-[10px]',
        way.key.main ? 'key-primary' : 'bg-muted text-foreground',
        loading && 'opacity-50',
      )}
    >
      {way.key.main && (
        <PlusIcon aria-hidden className="size-4 max-[359px]:hidden" />
      )}
      {way.key.label}
    </span>
  )
}

/**
 * One way of « Double authentification »: its disc, its name, a few words
 * saying what it is, then « Actif » or its key in a word (the owner,
 * 2026-12-25: names and « + » discs alone were not clear). The whole line is
 * the key.
 */
export function Way({
  icon,
  colour,
  label,
  way,
  loading,
  onClick,
}: {
  icon: ReactNode
  colour: string
  label: string
  way: WayFacts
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
      <span className="min-w-0 flex-1 [overflow-wrap:normal]">
        <span className="block text-[16px] font-medium max-[359px]:text-[14.5px]">
          {label}
        </span>
        <span className="text-muted-foreground block text-[13px] leading-snug">
          {way.on && way.key ? 'Actif · ' : ''}
          {way.hint}
        </span>
      </span>
      <WayKey way={way} loading={loading} />
    </>
  )
  const layout =
    'flex min-h-14 w-full items-center gap-2.5 px-1 py-1.5 max-[359px]:gap-2'
  return (
    <li>
      {onClick && way.key ? (
        <button
          type="button"
          disabled={loading}
          onClick={onClick}
          className={cn(
            layout,
            'hover:bg-muted focus-visible:ring-ring/50 rounded-control text-left outline-none focus-visible:ring-[3px]',
          )}
        >
          {body}
        </button>
      ) : (
        <div className={layout}>{body}</div>
      )}
    </li>
  )
}
