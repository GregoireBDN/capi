import {
  cn,
  IconDisc,
  OptionRow,
  SETTING_GROUP_CLASS,
  SettingRow,
} from '@capi/ui'
import {
  ArrowDownLeftIcon,
  ArrowLeftRightIcon,
  ArrowUpRightIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'
import type { TransactionKind } from '#/api/types.gen'
import { TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import { FieldLine, SheetScroll } from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'
import { PANEL_PAGE } from './ColorPalette'
import { KIND_TILES } from './kind-tiles'

const ICONS: Record<TransactionKind, LucideIcon> = {
  expense: ArrowUpRightIcon,
  income: ArrowDownLeftIcon,
  transfer: ArrowLeftRightIcon,
}

/** « Type › Dépense »; without › on a category whose type is locked. */
export function KindRow({
  value,
  locked,
  onOpen,
}: {
  value: TransactionKind
  locked: boolean
  onOpen: () => void
}) {
  const id = useId()
  const look = {
    icon: ICONS[value],
    color: 'var(--primary)',
    label: 'Type',
  }
  const { label } = KIND_TILES[value]
  if (!locked) return <SettingRow {...look} value={label} onClick={onOpen} />
  return (
    <FieldLine {...look} htmlFor={id}>
      <output
        id={id}
        className="text-muted-foreground block truncate px-1 text-right"
      >
        {label}
      </output>
    </FieldLine>
  )
}

/** « Type » in the form's place: one of the three, a tap takes it. */
export const kindPage = ({
  value,
  onBack,
  onPick,
}: {
  value: TransactionKind
  onBack: () => void
  onPick: (kind: TransactionKind) => void
}): HalfSheetPage => ({
  title: 'Type',
  onBack,
  content: (
    <SheetScroll className={PANEL_PAGE}>
      <div
        role="radiogroup"
        aria-label="Type"
        className={cn(SETTING_GROUP_CLASS, 'space-y-1')}
      >
        {TRANSACTION_KINDS.map((kind) => {
          const Icon = ICONS[kind]
          return (
            <OptionRow
              key={kind}
              tone="tint"
              selected={kind === value}
              leading={
                <IconDisc color="var(--primary)" tone="tint" size="lg">
                  <Icon />
                </IconDisc>
              }
              label={KIND_TILES[kind].label}
              onClick={() => {
                onPick(kind)
                onBack()
              }}
            />
          )
        })}
      </div>
    </SheetScroll>
  ),
})
