import { cn } from '@capi/ui'

interface CapiWordmarkProps {
  /** Sets the height (e.g. `h-8`); the width follows the wordmark. */
  className?: string
  /**
   * Keeps the ink images in dark mode too: on staging's yellow bar
   * (`env-banner`, #454) the light ones would vanish.
   */
  onBanner?: boolean
}

interface BrandImage {
  light: string
  dark: string
  width: number
  height: number
}

const WORDMARK: BrandImage = {
  light: '/brand/capi-nom.svg',
  dark: '/brand/capi-nom-clair.svg',
  width: 1558,
  height: 958,
}

/**
 * The « Capi » wordmark (« Étroit avec le point », the owner's choice of
 * 2026-12-23): the name in the app's narrow bold letters, in ink, the dot of
 * its « i » in the app's blue (`public/brand/`, written by
 * `scripts/generate-icons.mjs`).
 * Ink and blue on light, the dark theme's own ink and blue in dark mode.
 * The images follow the app's theme (`dark:` variant, the class or the
 * system), and the span carries the name once.
 */
export function CapiWordmark({
  className,
  onBanner = false,
}: CapiWordmarkProps) {
  return (
    <span
      role="img"
      aria-label="Capi"
      data-slot="wordmark"
      className={cn('inline-flex shrink-0', className)}
    >
      <Themed image={WORDMARK} onBanner={onBanner} />
    </span>
  )
}

/** `image` in ink, and in its light variant in dark mode unless on a banner. */
function Themed({ image, onBanner }: { image: BrandImage; onBanner: boolean }) {
  return (
    <>
      <img
        src={image.light}
        alt=""
        width={image.width}
        height={image.height}
        className={cn('h-full w-auto', !onBanner && 'dark:hidden')}
      />
      {!onBanner && (
        <img
          src={image.dark}
          alt=""
          width={image.width}
          height={image.height}
          className="hidden h-full w-auto dark:block"
        />
      )}
    </>
  )
}
