import { RECOVERY_KEY_PREVIEW } from '@capi/shared/security'

/**
 * The recovery code before it is made (#1568, the owner's choice « Le code
 * flouté »): a card with the code not made yet and what it is for in one
 * sentence; since 2026-12-30 the code is eight cases of stars, no longer
 * blurred letters (« bizarre »). On the code's blue screen, at the end of
 * the welcome and from Réglages › Sécurité.
 */
export function CodePreview() {
  const { label, about } = RECOVERY_KEY_PREVIEW
  return (
    <div className="card-surface rounded-card space-y-2 p-3 text-center max-[359px]:space-y-1 max-[359px]:p-2">
      <p className="text-muted-foreground text-xs font-semibold">{label}</p>
      <p
        aria-hidden
        className="text-primary grid grid-cols-4 gap-2 py-1 max-[359px]:gap-1"
      >
        {RECOVERY_KEY_PREVIEW.groups.map((group) => (
          <span
            key={group}
            className="bg-primary/12 flex h-8 items-center justify-center gap-0.5 rounded-lg max-[359px]:gap-px"
          >
            {STARS.map((star) => (
              <Star key={star} />
            ))}
          </span>
        ))}
      </p>
      <p className="text-sm font-medium text-balance max-[359px]:text-[0.65rem]">
        {about}
      </p>
    </div>
  )
}

/** One of Capi's stars: three bars with round ends, as hidden amounts. */
function Star() {
  return (
    <svg
      viewBox="-5 -5 10 10"
      className="size-2 max-[359px]:size-1.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    >
      <path d="M0-3.6V3.6M-3.12-1.8 3.12 1.8M-3.12 1.8 3.12-1.8" />
    </svg>
  )
}

const STARS = [0, 1, 2, 3]

/**
 * The code once made, in the same eight cases (the owner, 2026-12-30: the
 * real code takes the place of the stars).
 */
export function CodeShown({ code }: { code: string }) {
  return (
    <p
      data-testid="recovery-key"
      data-secret
      className="grid grid-cols-4 gap-2 py-1 text-center font-mono text-sm font-semibold tracking-wider whitespace-nowrap select-all max-[359px]:gap-1 max-[359px]:text-[0.65rem] max-[359px]:tracking-normal"
    >
      {code.split('-').map((group, index) => (
        <span
          key={index}
          className="bg-primary/12 flex h-8 items-center justify-center rounded-lg"
        >
          {group}
        </span>
      ))}
    </p>
  )
}
