import { RECOVERY_KEY_PANEL, RECOVERY_KEY_PREVIEW } from '@capi/shared/security'
import { cn } from '@capi/ui/lib/utils'
import { ShieldCheckIcon } from 'lucide-react'

/**
 * The recovery code before it is made (#1568, the owner's choice « Le code
 * flouté »): a card with the code drawn out of focus and what it is for in
 * one sentence. The welcome's last screen and the « Code anti-oubli »
 * sheet show the same drawing; the sheet shows it on its blue card (`CodeCard`).
 */
export function CodePreview() {
  const { label, about } = RECOVERY_KEY_PREVIEW
  return (
    <div className="card-surface rounded-card space-y-2 p-3 text-center max-[359px]:space-y-1 max-[359px]:p-2">
      <p className="text-muted-foreground text-xs font-semibold">{label}</p>
      <p
        aria-hidden
        className="grid grid-cols-4 gap-x-3 gap-y-2 py-1 font-mono text-base font-semibold tracking-wider blur-[5px] select-none max-[359px]:gap-x-1 max-[359px]:text-[0.65rem] max-[359px]:tracking-normal"
      >
        {RECOVERY_KEY_PREVIEW.groups.map((group) => (
          <span key={group} className="max-[359px]:nth-[n+5]:hidden">
            {group}
          </span>
        ))}
      </p>
      <p className="text-sm font-medium text-balance max-[359px]:text-[0.65rem]">
        {about}
      </p>
    </div>
  )
}

/**
 * The code in white on a card filled with the primary colour, on the « Code
 * anti-oubli » sheet (the owner's choice 2026-12-30, « Code sur une carte
 * bleue »): the drawing out of focus until the code is made, then `code`,
 * the real one, to keep.
 */
export function CodeCard({ code }: { code?: string }) {
  const groups = code ? code.split('-') : RECOVERY_KEY_PREVIEW.groups
  return (
    <div
      aria-hidden={!code}
      className="key-primary rounded-card shadow-glass-primary space-y-3 px-4 pt-4 pb-5"
    >
      <p
        aria-hidden
        className="flex items-center gap-2 text-sm font-semibold [&_svg]:size-4"
      >
        <ShieldCheckIcon />
        {RECOVERY_KEY_PANEL.card}
      </p>
      <p
        data-testid={code ? 'recovery-key' : undefined}
        className={cn(
          'grid grid-cols-4 gap-x-2 gap-y-3 text-center font-mono text-base font-semibold tracking-wider whitespace-nowrap max-[359px]:gap-x-1 max-[359px]:text-sm max-[359px]:tracking-normal',
          code ? 'select-all' : 'blur-[5px] select-none',
        )}
      >
        {groups.map((group, index) => (
          <span key={index}>{group}</span>
        ))}
      </p>
    </div>
  )
}
