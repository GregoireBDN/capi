import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@capi/ui'
import { usageFailed } from '#/lib/usage'
import { ERROR_TITLES } from './error-kind'
import type { ErrorKind } from './error-kind'

/** The illustration of `kind`, in the primary colour of the theme shown. */
export function ErrorArt({ kind }: { kind: ErrorKind }) {
  const image = 'h-full w-full object-contain'
  return (
    <span
      aria-hidden
      data-slot="error-art"
      data-kind={kind}
      className="block h-40 w-full max-w-60 shrink-0 [@media(max-height:700px)]:h-24"
    >
      <img
        src={`/errors/${kind}.svg`}
        alt=""
        className={cn(image, 'dark:hidden')}
      />
      <img
        src={`/errors/${kind}-dark.svg`}
        alt=""
        className={cn(image, 'hidden dark:block')}
      />
    </span>
  )
}

/**
 * The app's error screen (the owner's « Scènes en couleurs », #1296): one
 * illustration per kind of error, a few words, one button. `secondary` is a
 * quieter second way out, under the button.
 */
export function ErrorScreen({
  kind,
  title = ERROR_TITLES[kind],
  action,
  secondary,
  heading: Heading = 'h2',
  className,
}: {
  kind: ErrorKind
  title?: ReactNode
  action?: ReactNode
  secondary?: ReactNode
  /** `h1` when it is the whole page, without a page header above. */
  heading?: 'h1' | 'h2'
  className?: string
}) {
  // What stops a tester (#1523): its kind, nothing of the error.
  useEffect(() => usageFailed(kind), [kind])
  return (
    <div
      role="alert"
      data-slot="error-screen"
      className={cn(
        'flex w-full flex-1 flex-col items-center justify-center gap-5 px-4 py-10 text-center [@media(max-height:700px)]:gap-3 [@media(max-height:700px)]:py-4',
        className,
      )}
    >
      <ErrorArt kind={kind} />
      <Heading className="font-heading text-xl font-semibold tracking-tight text-balance">
        {title}
      </Heading>
      {(action || secondary) && (
        <div className="flex flex-col items-center gap-1.5">
          {action}
          {secondary}
        </div>
      )}
    </div>
  )
}
