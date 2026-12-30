import { cn } from '@capi/ui'

/**
 * Capi's mark alone, the « C » and its blue dot (`public/brand/`), in ink
 * on light and in the dark theme's ink in dark mode. Decorative: the page
 * names Capi beside it.
 */
export function CapiMark({ className }: { className?: string }) {
  return (
    <>
      <img
        src="/brand/capi-mark.svg"
        alt=""
        width={744}
        height={744}
        className={cn('dark:hidden', className)}
      />
      <img
        src="/brand/capi-mark-clair.svg"
        alt=""
        width={744}
        height={744}
        className={cn('hidden dark:block', className)}
      />
    </>
  )
}
