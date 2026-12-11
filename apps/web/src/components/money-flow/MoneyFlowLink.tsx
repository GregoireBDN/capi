import { Link } from '@tanstack/react-router'
import { ChevronRightIcon, WaypointsIcon } from 'lucide-react'
import { ROUTES } from '#/lib/routes'

/** The way into « Où va l'argent » from Bilans (#998): one row, few words. */
export function MoneyFlowLink({ month }: { month: string }) {
  return (
    <Link
      to={ROUTES.moneyFlow}
      search={{ month }}
      className="glass-card rounded-card flex min-h-14 items-center gap-3 px-4 py-3 active:brightness-95"
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full text-white"
        style={{ background: 'var(--chart-income)' }}
      >
        <WaypointsIcon className="size-5" />
      </span>
      <span className="flex-1 font-semibold">Où va l&apos;argent</span>
      <ChevronRightIcon aria-hidden className="text-muted-foreground size-5" />
    </Link>
  )
}
