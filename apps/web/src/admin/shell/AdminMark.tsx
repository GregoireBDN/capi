import { cn } from '@capi/ui'
import { CapiWordmark } from '#/components/brand'

const SHIELD =
  'M14.3 1.7a4.3 4.3 0 0 1 3.4 0l9.7 4A4.3 4.3 0 0 1 30 9.7v7.8c0 7.6-4.9 12.6-12.2 16a4.2 4.2 0 0 1-3.6 0C6.9 30.1 2 25.1 2 17.5V9.7a4.3 4.3 0 0 1 2.6-4z'

/**
 * The admin's shield beside « Capi » (#1682, the owner's « Écusson »): the
 * app's blue with a crown whose points are the dot of the logo's « i ».
 * The same drawing as the site's icon (`public-admin/icons/admin.svg`).
 */
function AdminShield({ className }: { className?: string }) {
  return (
    <svg
      role="img"
      aria-label="Admin"
      viewBox="0 0 32 36"
      className={cn('shrink-0', className)}
    >
      <path className="fill-primary" d={SHIELD} />
      <g className="fill-primary-foreground stroke-primary-foreground">
        <path
          strokeWidth="1.6"
          strokeLinejoin="round"
          d="M9 14.6l3.7 2.7L16 12.4l3.3 4.9L23 14.6l-1.1 6.7H10.1z"
        />
        <g stroke="none">
          <circle cx="8.8" cy="12.2" r="1.75" />
          <circle cx="16" cy="9.7" r="1.9" />
          <circle cx="23.2" cy="12.2" r="1.75" />
          <rect x="9.3" y="23.4" width="13.4" height="2.3" rx="1.15" />
        </g>
      </g>
    </svg>
  )
}

const SIZES = {
  header: { shield: 'h-[31px]', word: 'h-[30px] translate-y-[9%]' },
  column: { shield: 'h-[42px]', word: 'h-[38px] translate-y-[9%]' },
  page: {
    shield: 'h-12 [@media(max-height:700px)]:h-9',
    word: 'h-14 [@media(max-height:700px)]:h-10',
  },
}

/**
 * The shield, then « Capi »: a phone's header, a computer's column, the
 * sign-in page. The shield leads, as an icon before its name: over the
 * column's icons, the name over their words.
 */
export function AdminBrand({ size }: { size: keyof typeof SIZES }) {
  return (
    <span className="flex items-center gap-2.5">
      <AdminShield className={SIZES[size].shield} />
      <CapiWordmark className={SIZES[size].word} />
    </span>
  )
}
