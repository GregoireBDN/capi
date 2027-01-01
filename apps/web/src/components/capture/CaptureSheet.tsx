import {
  Button,
  CategoryIcon,
  IconDisc,
  Sheet,
  SheetBar,
  SheetContent,
  Switch,
  cn,
  useIsMobile,
} from '@capi/ui'
import { CheckIcon, CreditCardIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import type {
  AccountDto,
  CaptureInboxLineDto,
  CategoryDto,
} from '#/api/types.gen'
import { CategoryPicker } from '#/components/categories'
import {
  DeleteKey,
  EDITOR_STEADY_HEIGHT,
  editorSide,
  FORM_SHEET_KEY,
  FormSheetFooter,
} from '#/components/sheets'
import { Amount } from '#/components/transactions'
import { formatShortDay } from '@capi/shared/period'
import { AccountChoice } from './AccountChoice'
import {
  captureKinds,
  foreignAmount,
  isMoneyIn,
  SOURCE_LABELS,
} from '@capi/shared/captures'
import { SOURCE_ICONS } from './source-icons'

/** What « Valider » sends: the category, and whether to make it a rule. */
export interface CaptureFiling {
  line: CaptureInboxLineDto
  category: CategoryDto
  always: boolean
  /** A new card's account (#1018): the card is placed there for good. */
  accountId?: string
}

/**
 * One captured payment, opened from « Paiements notés » (#1017, the owner's
 * ask 2026-12-18: the actions in a big panel, not in a small card). The
 * payment on top (where it came from, merchant, amount, day and card), then
 * every category to pick from (the rule's picked to start with; money in is
 * an income or a refund, #1834). Once one is picked, it shows at the foot
 * with « Toujours », to file the merchant there from now on, over
 * « Valider »; « Supprimer » under it (#1555, the same as the app). A card the phone names for the
 * first time asks which account it pays from (#1018), one tap, the
 * default account picked to start with.
 */
export function CaptureSheet({
  line,
  categories,
  accounts,
  year,
  busy,
  onClose,
  onConfirm,
  onDelete,
}: {
  /** The line opened; `null` when closed. */
  line: CaptureInboxLineDto | null
  categories: readonly CategoryDto[]
  /** The accounts a new card can be placed on. */
  accounts: readonly AccountDto[]
  year: string
  busy: boolean
  onClose: () => void
  onConfirm: (filing: CaptureFiling) => void
  onDelete: (line: CaptureInboxLineDto) => void
}) {
  const isMobile = useIsMobile()
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [always, setAlways] = useState(false)
  const [accountId, setAccountId] = useState<string | null>(null)
  // A fresh choice on every line opened.
  useEffect(() => {
    setChosenId(line?.categoryId ?? null)
    setAlways(false)
    setAccountId(line?.accountId ?? null)
  }, [line])
  const askCard = line !== null && line.newCard && line.card !== null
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
        {/* One thing scrolls, the payment with the tiles, as in the app: on a
            small phone the tiles would have a line of their own only. */}
        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain [&_[data-sheet-scroll]]:overflow-visible">
          <SheetBar
            title="Paiement noté"
            titleControl={line && <Payment line={line} year={year} />}
          />
          {askCard && (
            <CardQuestion
              card={line.card ?? ''}
              accounts={accounts}
              value={accountId}
              onChange={setAccountId}
              disabled={busy}
            />
          )}
          {line && (
            <CategoryPicker
              categories={categories}
              value={chosenId}
              kinds={captureKinds(line)}
              moneyIn={isMoneyIn(line)}
              onPick={setChosenId}
            />
          )}
        </div>
        <FormSheetFooter>
          {chosen && line && (
            <>
              <ChosenRow
                category={chosen}
                merchant={line.merchant}
                ruled={ruled}
                always={always}
                onAlwaysChange={setAlways}
              />
              <Button
                type="button"
                className={FORM_SHEET_KEY}
                disabled={busy}
                onClick={() =>
                  onConfirm({
                    line,
                    category: chosen,
                    always: always && !ruled,
                    ...(askCard && accountId ? { accountId } : {}),
                  })
                }
              >
                <CheckIcon aria-hidden strokeWidth={2.6} />
                Valider
              </Button>
            </>
          )}
          <div className="pt-1">
            <DeleteKey
              disabled={busy || !line}
              onClick={() => line && onDelete(line)}
            />
          </div>
        </FormSheetFooter>
      </SheetContent>
    </Sheet>
  )
}

/** A card seen for the first time: which account it pays from. */
function CardQuestion({
  card,
  accounts,
  value,
  onChange,
  disabled,
}: {
  card: string
  accounts: readonly AccountDto[]
  value: string | null
  onChange: (accountId: string) => void
  disabled: boolean
}) {
  return (
    <div className="space-y-2 px-4 pb-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <CreditCardIcon aria-hidden className="text-primary size-4 shrink-0" />
        <span className="min-w-0 truncate">{card}</span>
        <span className="text-muted-foreground shrink-0 font-normal">
          paie depuis
        </span>
      </p>
      <AccountChoice
        label={`Compte de la carte ${card}`}
        accounts={accounts}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
    </div>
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
    <div className="flex flex-col items-center gap-1 pb-2 text-center">
      <IconDisc color="var(--primary)" tone="tint" size="lg">
        <Icon />
      </IconDisc>
      <p className="max-w-full truncate font-medium">{line.merchant}</p>
      <p className="text-[34px] leading-tight font-bold tabular-nums">
        {foreignAmount(line) ?? <Amount cents={line.amountCents} />}
      </p>
      <p className="text-muted-foreground max-w-full truncate text-sm">
        {facts}
      </p>
    </div>
  )
}

/**
 * The category picked, over « Valider », in sight wherever the list is, and
 * « Toujours » beside it: a rule files this merchant there from now on (none
 * when a rule already does).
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
    <div className="card-surface rounded-card mb-1 flex min-h-[54px] min-w-0 items-center gap-2.5 px-3 text-[17px] leading-tight max-[359px]:text-[15px]">
      <CategoryIcon icon={category.icon} color={category.color} size="sm" />
      <span className="line-clamp-2 min-w-0 flex-1 font-medium">
        {category.name}
      </span>
      {!ruled && (
        <label
          htmlFor={id}
          className="flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2"
          title={`Toujours classer «\u00a0${merchant}\u00a0» ici`}
        >
          Toujours
          <Switch
            id={id}
            checked={always}
            onCheckedChange={onAlwaysChange}
            aria-label={`Toujours classer «\u00a0${merchant}\u00a0» dans ${category.name}`}
          />
        </label>
      )}
    </div>
  )
}
