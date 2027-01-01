import type { ReactNode } from 'react'
import { cn } from '@capi/ui'
import { EnvironmentBadge } from '#/components/app-shell'
import { CapiWordmark } from '#/components/brand'
import { useAppEnvironment } from '#/lib/app-environment'

/**
 * The frame of the signed-out pages (the owner's « Tout bleu », 2026-12-30):
 * the whole screen in the welcome's blue (`.welcome-blue`), the name in
 * large, then what the page asks, coming up. Sign in is straight on the
 * blue; sign up, forgotten password, reset and email check are a white card
 * on it. On a phone the name takes the room above and the keys sit low; it
 * fits one phone screen (320×568) with the keyboard closed. A page to read
 * stays on the pale page.
 */
export function AuthFrame({
  children,
  brand = true,
  wide = false,
  line,
}: {
  children: ReactNode
  /** False for a step of its own (the passkey offer): no name above. */
  brand?: boolean
  /** A page to read (the legal pages, #571): wider, from the top. */
  wide?: boolean
  /** Said under the name instead of the tagline: who invites (#1893). */
  line?: string
}) {
  return (
    <div className="welcome relative isolate flex flex-1 flex-col">
      {!wide && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 -z-10 bg-(--w-blue)"
        />
      )}
      <main
        className={cn(
          'mx-auto flex w-full flex-1 flex-col items-center gap-5 px-4 py-6',
          wide
            ? 'max-w-xl justify-start'
            : 'welcome-blue max-w-sm justify-center [@media(max-height:700px)]:gap-2.5 [@media(max-height:700px)]:py-2',
        )}
      >
        {brand ? (
          <AuthBrand large={!wide} line={line} />
        ) : (
          line && <AuthLine>{line}</AuthLine>
        )}
        {wide ? (
          children
        ) : (
          <div className="welcome-rise contents">{children}</div>
        )}
      </main>
    </div>
  )
}

function AuthLine({ children }: { children: ReactNode }) {
  return (
    <p className="text-center text-lg font-semibold text-balance">{children}</p>
  )
}

function AuthBrand({ large, line }: { large: boolean; line?: string }) {
  const environment = useAppEnvironment()
  return (
    <header
      className={cn(
        'flex flex-col items-center gap-1.5 text-center',
        // On a phone the name has the room above, the keys sit low.
        large && 'max-sm:flex-1 max-sm:justify-center',
      )}
    >
      {/* The environment's mark beside the name, as in the header (#504,
          #581), larger here; none on production. */}
      <div className="flex items-center gap-2">
        <CapiWordmark
          className={cn(
            large ? 'h-20' : 'h-14',
            '[@media(max-height:700px)]:h-11',
          )}
        />
        <EnvironmentBadge
          environment={environment}
          className="size-9 [&_svg]:size-[0.9rem]"
        />
      </div>
      {line ? (
        <AuthLine>{line}</AuthLine>
      ) : (
        <p className="text-muted-foreground text-sm [@media(max-height:700px)]:hidden">
          Tes comptes, d’un coup d’œil.
        </p>
      )}
    </header>
  )
}

/**
 * What a signed-out page asks, with an optional short title: a white card
 * on the blue, or (`bare`, the sign-in) straight on the blue. Its fields
 * sit straight on it: filled, they keep the fill of an empty one, never
 * white on white (the owner, 2026-12-29).
 */
export function AuthPanel({
  title,
  children,
  className,
  bare = false,
}: {
  title?: ReactNode
  children: ReactNode
  className?: string
  /** No card: the keys and fields are on the blue itself. */
  bare?: boolean
}) {
  return (
    <section
      className={cn(
        'w-full space-y-3',
        bare
          ? // A field in use is a paler blue, never the card's white.
            '[--card:color-mix(in_oklab,var(--w-on)_26%,transparent)]'
          : 'card-surface rounded-sheet p-4 [@media(max-height:700px)]:p-3',
        '[--field-filled-shadow:none] [--field-filled:var(--glass-fill)]',
        className,
      )}
    >
      {title && (
        <h1 className="font-heading text-center text-lg font-semibold tracking-tight text-balance">
          {title}
        </h1>
      )}
      {children}
    </section>
  )
}

/** A quiet link under the card (sign up, back to sign in). */
export function AuthFooter({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground text-center text-sm">{children}</p>
}
