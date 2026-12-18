import {
  Button,
  CategoryIcon,
  IconDisc,
  Sheet,
  SheetBar,
  SheetContent,
  SheetFooter,
  Switch,
  cn,
  useIsMobile,
} from '@capi/ui'
import { CheckIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import type { CaptureInboxLineDto, CategoryDto } from '#/api/types.gen'
import { CategoryPicker } from '#/components/categories'
import { EDITOR_STEADY_HEIGHT, editorSide } from '#/components/sheets'
import { Amount } from '#/components/transactions'
import { formatShortDay } from '#/lib/period'
import { captureKind, foreignAmount, SOURCE_LABELS } from './capture-view'
import { SOURCE_ICONS } from './source-icons'

/** What « Valider » sends: the category, and whether to make it a rule. */
export interface CaptureFiling {
  line: CaptureInboxLineDto
  category: CategoryDto
  always: boolean
}

/**
 * One captured payment, opened from « À confirmer » (#1017, the owner's
 * ask 2026-12-18: the actions in a big panel, not in a small card). The
 * payment on top (where it came from, merchant, amount, day and card),
 * every category of its kind to pick from (the rule's picked to start
 * with, the most used first), « Toujours » to file the merchant there from
 * now on, then « Valider » or the bin.
 */
export function CaptureSheet({
  line,
  categories,
  mostUsed,
  year,
  busy,
  onClose,
  onConfirm,
  onDelete,
}: {
  /** The line opened; `null` when closed. */
  line: CaptureInboxLineDto | null
  categories: readonly CategoryDto[]
  mostUsed: readonly string[]
  year: string
  busy: boolean
  onClose: () => void
  onConfirm: (filing: CaptureFiling) => void
  onDelete: (line: CaptureInboxLineDto) => void
}) {
  const isMobile = useIsMobile()
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [always, setAlways] = useState(false)
  // A fresh choice on every line opened.
  useEffect(() => {
    setChosenId(line?.categoryId ?? null)
    setAlways(false)
  }, [line])
  const chosen = categories.find((category) => category.id === chosenId)
  // The rule already files this merchant there: no « Toujours ».
  const ruled = chosen !== undefined && chosen.id === line?.categoryId

  return (
    <Sheet
      open={line !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <SheetContent
        side={editorSide(isMobile)}
        className={cn('gap-0', EDITOR_STEADY_HEIGHT)}
      >
        <SheetBar title="À confirmer" />
        {line && <Payment line={line} year={year} />}
        {line && (
          <CategoryPicker
            categories={categories}
            value={chosenId}
            kinds={[captureKind(line)]}
            preferred={mostUsed}
            onPick={setChosenId}
          />
        )}
        <SheetFooter className="glass-panel gap-3 pt-3">
          {chosen && line && (
            <ChosenRow
              category={chosen}
              merchant={line.merchant}
              ruled={ruled}
              always={always}
              onAlwaysChange={setAlways}
            />
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="danger"
              ghost
              iconOnly
              aria-label="Supprimer"
              title="Supprimer"
              disabled={busy || !line}
              onClick={() => line && onDelete(line)}
            >
              <Trash2Icon />
            </Button>
            <Button
              type="button"
              className="flex-1"
              iconStart={<CheckIcon />}
              disabled={busy || !chosen}
              onClick={() =>
                line &&
                chosen &&
                onConfirm({ line, category: chosen, always: always && !ruled })
              }
            >
              Valider
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

/** The payment, as the phone captured it. */
function Payment({ line, year }: { line: CaptureInboxLineDto; year: string }) {
  const Icon = SOURCE_ICONS[line.source]
  const facts = [
    formatShortDay(line.day, year),
    line.card,
    SOURCE_LABELS[line.source],
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div className="flex flex-col items-center gap-1.5 px-4 pt-2 pb-3 text-center">
      <IconDisc color="var(--primary)" tone="tint" size="lg">
        <Icon />
      </IconDisc>
      <p className="max-w-full truncate font-medium">{line.merchant}</p>
      <p className="text-2xl font-semibold tabular-nums">
        {foreignAmount(line) ?? <Amount cents={line.amountCents} />}
      </p>
      <p className="text-muted-foreground max-w-full truncate text-sm">
        {facts}
      </p>
    </div>
  )
}

/**
 * The category picked, and « Toujours » beside it: a rule files this
 * merchant there from now on (none when a rule already does).
 */
function ChosenRow({
  category,
  merchant,
  ruled,
  always,
  onAlwaysChange,
}: {
  category: CategoryDto
  merchant: string
  ruled: boolean
  always: boolean
  onAlwaysChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <div className="flex min-h-11 min-w-0 items-center gap-3 text-sm">
      <CategoryIcon icon={category.icon} color={category.color} size="sm" />
      <span className="min-w-0 flex-1 truncate font-medium">
        {category.name}
      </span>
      {!ruled && (
        <>
          <label
            htmlFor={id}
            className="text-muted-foreground shrink-0"
            title={`Toujours classer «\u00a0${merchant}\u00a0» ici`}
          >
            Toujours
          </label>
          <Switch
            id={id}
            checked={always}
            onCheckedChange={onAlwaysChange}
            aria-label={`Toujours classer «\u00a0${merchant}\u00a0» dans ${category.name}`}
          />
        </>
      )}
    </div>
  )
}
