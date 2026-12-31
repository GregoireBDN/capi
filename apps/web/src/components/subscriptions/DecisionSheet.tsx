import {
  Button,
  ItemRow,
  Sheet,
  SheetBar,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import type { ReactNode } from 'react'
import type { RecurringItemDto } from '#/api/types.gen'
import { HalfSheetContent, useWhileOpen } from '#/components/sheets'
import { RecurringAvatar } from './RecurringAvatar'
import { markColor } from './SectionChoice'
import { SubscriptionMark } from './SubscriptionMark'

interface SheetAction {
  label: string
  onClick: () => void
  loading?: boolean
}

/**
 * The shape of every yes or no on Abonnements (#1268): what it is, its
 * amount, a few short facts, one sentence saying what each key does, then
 * the two keys; a quiet third way under them.
 */
export function DecisionFrame({
  open,
  mark,
  name,
  amount,
  facts,
  explain,
  confirm,
  refuse,
  more,
  onOpenChange,
}: {
  open: boolean
  mark: ReactNode
  name: string
  amount: ReactNode
  facts: readonly (string | null)[]
  /** What the two keys do, in one or two short sentences. */
  explain: string
  confirm: SheetAction
  refuse: SheetAction & { danger?: boolean }
  more?: SheetAction
  onOpenChange: (open: boolean) => void
}) {
  // Read here, mounted while closed: it says « computer » at first.
  const isMobile = useIsMobile()
  const busy =
    confirm.loading === true ||
    refuse.loading === true ||
    more?.loading === true
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <HalfSheetContent isMobile={isMobile}>
        <SheetBar
          title={
            <span className="flex min-w-0 items-center gap-3">
              {mark}
              <span className="truncate">{name}</span>
            </span>
          }
        />
        <SheetDescription className="sr-only">{explain}</SheetDescription>
        <div className="space-y-5 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="space-y-1">
            <p className="text-3xl font-bold tracking-tight tabular-nums">
              {amount}
            </p>
            {facts
              .filter((fact) => fact !== null)
              .map((fact) => (
                <p
                  key={fact}
                  className="text-muted-foreground text-sm break-words"
                >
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
              className="min-w-0"
              loading={confirm.loading}
              disabled={busy}
              onClick={confirm.onClick}
            >
              <span className="truncate">{confirm.label}</span>
            </Button>
          </div>
          {more && (
            <Button
              ghost
              size="sm"
              variant="secondary"
              className="w-full"
              loading={more.loading}
              disabled={busy}
              onClick={more.onClick}
            >
              {more.label}
            </Button>
          )}
        </div>
      </HalfSheetContent>
    </Sheet>
  )
}

/**
 * A decision on one item, opened from its row in « À vérifier »
 * (2026-12-19, the owner: the row stays short, a tap opens a panel with
 * more to read before deciding); « Tout voir » opens the full editor.
 */
export function DecisionSheet({
  item: opened,
  today,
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
  amount: (item: RecurringItemDto) => ReactNode
  facts: (item: RecurringItemDto) => readonly (string | null)[]
  explain: string
  confirm: SheetAction
  refuse: SheetAction & { danger?: boolean }
  onMore?: (item: RecurringItemDto) => void
  onOpenChange: (open: boolean) => void
}) {
  const item = useWhileOpen(opened !== null, opened)
  if (!item) return null
  return (
    <DecisionFrame
      open={opened !== null}
      mark={
        <RecurringAvatar item={item} today={today} color={markColor(item)} />
      }
      name={item.name}
      amount={amount(item)}
      facts={facts(item)}
      explain={explain}
      confirm={confirm}
      refuse={refuse}
      more={onMore && { label: 'Tout voir', onClick: () => onMore(item) }}
      onOpenChange={onOpenChange}
    />
  )
}

/**
 * A row of « À vérifier »: the mark, the name, one short line, the amount
 * and a chevron (the owner: it shows the row opens its `DecisionSheet`).
 */
export function DecisionRow({
  item,
  amount,
  line,
  onOpen,
}: {
  item: RecurringItemDto
  amount: ReactNode
  line: ReactNode
  onOpen: () => void
}) {
  return (
    <ItemRow
      onClick={onOpen}
      aria-label={`Ouvrir ${item.name}`}
      className="px-2.5"
      leading={
        <SubscriptionMark
          name={item.name}
          icon={item.icon}
          color={markColor(item)}
        />
      }
      title={item.name}
      wrapTitle
      subtitle={<span>{line}</span>}
      amount={amount}
    />
  )
}
