import * as React from 'react'

/* ============================================================================
 * PICTURE
 *
 * A logo or a picture the app serves itself. A request can always be refused
 * or lost (a rate limit, a tunnel, a train): the browser then draws its own
 * « broken image » icon and never asks again. Here the picture's stand-in is
 * drawn instead, and the picture is asked again by itself.
 * ========================================================================= */

/** How long to wait before each new try, then it waits for the network. */
export const PICTURE_RETRY_DELAYS_MS = [2_000, 8_000, 30_000, 60_000] as const

/** The wait before try number `attempt` (0 is the first), if there is one. */
export function pictureRetryDelay(attempt: number): number | undefined {
  return PICTURE_RETRY_DELAYS_MS[attempt]
}

type PictureProps = Omit<React.ComponentProps<'img'>, 'src' | 'ref'> & {
  src: string
  /**
   * Drawn in the picture's place while it cannot be had (an initial, an
   * icon), sized by the caller like the picture.
   */
  fallback?: React.ReactNode
}

interface Missing {
  src: string
  /** Tries that failed in a row. */
  failures: number
}

/** Asks again after each wait, and whenever the network or the page is back. */
function useRetry(missing: Missing | null, retry: () => void) {
  React.useEffect(() => {
    if (!missing) return
    const delay = pictureRetryDelay(missing.failures - 1)
    const timer = delay === undefined ? undefined : setTimeout(retry, delay)
    const back = () => {
      if (document.visibilityState === 'visible') retry()
    }
    window.addEventListener('online', retry)
    document.addEventListener('visibilitychange', back)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('online', retry)
      document.removeEventListener('visibilitychange', back)
    }
  }, [missing, retry])
}

/**
 * An `<img>` that never shows the browser's broken image: while its file
 * does not come, `fallback` stands in its place and the file is asked again
 * (after 2 s, 8 s, 30 s and 60 s, then when the network or the page comes
 * back). Decorative by default (`alt=""`).
 */
function Picture({ src, fallback, alt = '', hidden, ...props }: PictureProps) {
  const [missing, setMissing] = React.useState<Missing | null>(null)
  const [attempt, setAttempt] = React.useState(0)
  const failed = missing?.src === src

  const onMissing = React.useCallback(() => {
    setMissing((before) => ({
      src,
      failures: before?.src === src ? before.failures + 1 : 1,
    }))
  }, [src])
  const retry = React.useCallback(() => setAttempt((n) => n + 1), [])
  useRetry(failed ? missing : null, retry)

  // A picture that failed before React was listening (a page drawn by the
  // server): `decode()` refuses a broken one, whatever its kind (an SVG
  // without a size has no `naturalWidth` to read in every browser).
  const seen = React.useCallback(
    (image: HTMLImageElement | null) => {
      if (!image?.complete || typeof image.decode !== 'function') return
      image.decode().catch(() => {
        if (image.isConnected) onMissing()
      })
    },
    [onMissing],
  )

  return (
    <>
      {failed ? fallback : null}
      <img
        {...props}
        // A new element per try: the browser asks for the file again.
        key={attempt}
        ref={seen}
        src={src}
        alt={alt}
        hidden={failed || hidden}
        onLoad={(event) => {
          setMissing(null)
          props.onLoad?.(event)
        }}
        onError={(event) => {
          onMissing()
          props.onError?.(event)
        }}
      />
    </>
  )
}

export { Picture }
export type { PictureProps }
