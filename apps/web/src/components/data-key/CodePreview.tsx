import { RECOVERY_KEY_PREVIEW } from '@capi/shared/security'

/**
 * The recovery code before it is made (#1568, the owner's choice « Le code
 * flouté »): a card with the code drawn out of focus and what it is for in
 * one sentence. The welcome's last screen and the « Code de secours »
 * sheet show the same one; `label` and `about` are the sheet's own words (« vous »).
 */
export function CodePreview({
  label = RECOVERY_KEY_PREVIEW.label,
  about = RECOVERY_KEY_PREVIEW.about,
}: {
  label?: string
  about?: string
}) {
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
