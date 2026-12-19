import {
  Button,
  cn,
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
} from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { RecurringItemDto } from '#/api/types.gen'
import { ROW_BUTTON } from '#/lib/row-list'
import { RecurringAvatar } from './RecurringAvatar'

interface SheetAction {
  label: string
  onClick: () => void
  loading?: boolean
}

/**
 * A decision on one item, opened from its row in « À traiter »
 * (2026-12-19, the owner: the row stays short, a tap opens a panel with
 * more to read before deciding). The amount, a few short facts, one
 * sentence saying what each key does, then the two keys; « Tout voir »
 * opens the full editor.
 */
export function DecisionSheet({
  item,
  today,
  color,
  amount,
  facts,
  explain,
  confirm,
  refuse,
  onMore,
  onOpenChange,
}: {
  item: RecurringItemDto | null
  today: string
  /** Its section's colour, for the monogram. */
  color: string
  amount: (item: RecurringItemDto) => ReactNode
  facts: (item: RecurringItemDto) => readonly (string | null)[]
  /** What the two keys do, in one or two short sentences. */
  explain: string
  confirm: SheetAction
  refuse: SheetAction & { danger?: boolean }
  onMore?: (item: RecurringItemDto) => void
  onOpenChange: (open: boolean) => void
}) {
  const busy = confirm.loading === true || refuse.loading === true
  return (
    <Sheet open={item !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="data-[side=bottom]:pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {item && (
          <>
            <SheetBar
              title={
                <span className="flex min-w-0 items-center gap-3">
                  <RecurringAvatar item={item} today={today} color={color} />
                  <span className="truncate">{item.name}</span>
                </span>
              }
            />
            <SheetDescription className="sr-only">{explain}</SheetDescription>
            <div className="space-y-5 px-4 pt-2">
              <div className="space-y-1">
                <p className="text-3xl font-bold tracking-tight tabular-nums">
                  {amount(item)}
                </p>
                {facts(item)
                  .filter((fact) => fact !== null)
                  .map((fact) => (
                    <p key={fact} className="text-muted-foreground text-sm">
                      {fact}
                    </p>
                  ))}
              </div>
              <p aria-hidden="true" className="text-sm">
                {explain}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="lg"
                  outline
                  variant={refuse.danger ? 'danger' : 'secondary'}
                  loading={refuse.loading}
                  disabled={busy}
                  onClick={refuse.onClick}
                >
                  {refuse.label}
                </Button>
                <Button
                  size="lg"
                  loading={confirm.loading}
                  disabled={busy}
                  onClick={confirm.onClick}
                >
                  {confirm.label}
                </Button>
              </div>
              {onMore && (
                <Button
                  ghost
                  size="sm"
                  variant="secondary"
                  className="w-full"
                  onClick={() => onMore(item)}
                >
                  Tout voir
                </Button>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

/**
 * A row of « À traiter »: the monogram, the name, the amount and one short
 * line, a chevron (the owner: it shows the row opens); a tap opens its `DecisionSheet`.
 */
export function DecisionRow({
  item,
  today,
  color,
  amount,
  line,
  onOpen,
}: {
  item: RecurringItemDto
  today: string
  color: string
  amount: ReactNode
  line: ReactNode
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Ouvrir ${item.name}`}
      className={cn(ROW_BUTTON, 'flex min-w-0 items-center gap-3 px-2.5 py-2')}
    >
      <RecurringAvatar item={item} today={today} color={color} />
      {/* The name alone on its line, so it stays whole; the amount
          leads the line under it. */}
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="block truncate font-medium">{item.name}</span>
        <span className="text-muted-foreground block truncate text-xs">
          <span className="text-foreground font-semibold tabular-nums">
            {amount}
          </span>
          {' · '}
          {line}
        </span>
      </span>
      <ChevronRightIcon
        aria-hidden="true"
        className="text-muted-foreground -ms-1 size-4 shrink-0"
      />
    </button>
  )
}
