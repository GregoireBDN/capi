import { ChevronRightIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** A line of « C'est bon ? »: tapping it goes back to its step. */
export function RecapRow({
  label,
  onEdit,
  children,
}: {
  label: string
  onEdit: () => void
  children: ReactNode
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Modifier : ${label}`}
        className="hover:bg-muted/60 focus-visible:ring-ring flex min-h-11 w-full items-center gap-3 p-3 text-left text-sm outline-none focus-visible:ring-2"
      >
        <span className="min-w-0 flex-1 break-normal">
          <span className="text-muted-foreground block text-xs">{label}</span>
          <span className="block font-medium">{children}</span>
        </span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </button>
    </li>
  )
}
