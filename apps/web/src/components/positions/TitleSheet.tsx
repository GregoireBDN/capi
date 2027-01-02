import { TITLE_PRICE, titleCard } from '@capi/shared/title-card'
import type { TITLES_IN } from '@capi/shared/titles'
import { TRADE_WORDS } from '@capi/shared/trades'
import type { TradeSide } from '@capi/shared/trades'
import {
  cn,
  IconDisc,
  PANEL_FIRST_ROW,
  Sheet,
  SheetHiddenBar,
  useIsMobile,
} from '@capi/ui'
import { MinusIcon, PencilIcon, PlusIcon, TagIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import {
  ChoiceField,
  FormSheetBody,
  FormSheetSave,
  HalfSheetContent,
  MoneyCard,
  PanelPages,
  useWhileOpen,
} from '#/components/sheets'
import { HoldingWorth } from '#/components/steps'
import { LineEditor } from './LineEditor'
import { PriceSheet } from './PriceAndCashSheets'
import { titleBadge } from './TitleBadge'
import { TradeSheet } from './TradeSheet'

/** What a title can turn to, each a page of its panel. */
type TitleForm = TradeSide | 'price' | 'line'

/** The account that holds the title. */
interface Held {
  accountId: string
  /** What all the titles and the cash are worth. */
  totalCents: number
  where: keyof typeof TITLES_IN
  /** Not an archived one. */
  writable: boolean
}

/**
 * A title held in a PEA or a compte-titres (#1956, after the owner's « pas
 * clair » on the one that unfolded in the list): a half panel on the card of
 * every panel, its value, what it gained, how many and what was paid; then
 * its price, a field one can tap, and « Acheté », « Vendu », « Modifier ».
 * Each is a page of the same panel, back to the title once saved.
 */
export function TitleSheet({
  line,
  today,
  onClose,
  ...held
}: Held & {
  /** The title open, as the account holds it now; null when none is. */
  line: PositionLineDto | null
  today: string
  onClose: () => void
}) {
  const isMobile = useIsMobile()
  const shown = useWhileOpen(line !== null, line)
  return (
    <Sheet open={line !== null} onOpenChange={(next) => !next && onClose()}>
      <HalfSheetContent isMobile={isMobile}>
        {shown && (
          <PanelPages key={shown.isin} fits={!isMobile}>
            {(turn) => (
              <TitlePage
                {...held}
                line={shown}
                today={today}
                onOpen={(form) =>
                  turn((back) => (
                    <TitleFormPage
                      form={form}
                      accountId={held.accountId}
                      line={shown}
                      today={today}
                      onBack={back}
                    />
                  ))
                }
              />
            )}
          </PanelPages>
        )}
      </HalfSheetContent>
    </Sheet>
  )
}

/** The title itself: what it is worth and why, then what can be done. */
function TitlePage({
  line,
  totalCents,
  where,
  writable,
  today,
  onOpen,
}: Omit<Held, 'accountId'> & {
  line: PositionLineDto
  today: string
  onOpen: (form: TitleForm) => void
}) {
  const { name, code, worthCents, gain, facts, price } = titleCard(
    line,
    { totalCents, where },
    today,
  )
  const priced = price && {
    label: TITLE_PRICE.label,
    value: price.value,
  }
  return (
    <>
      <SheetHiddenBar title={name} description={code} />
      <FormSheetBody className={cn(PANEL_FIRST_ROW, 'pb-2')}>
        <MoneyCard
          badge={titleBadge(line)}
          name={name}
          gesture={code}
          facts={!writable && priced ? [...facts, priced] : facts}
        >
          <HoldingWorth cents={worthCents} gain={gain} />
        </MoneyCard>
        {writable && (
          <ChoiceField
            label={TITLE_PRICE.label}
            icon={
              <IconDisc size="lg" tone="tint" color="var(--primary)">
                <TagIcon />
              </IconDisc>
            }
            value={price?.value ?? TITLE_PRICE.none}
            note={price?.day}
            hint={price === null}
            onOpen={() => onOpen('price')}
          />
        )}
      </FormSheetBody>
      {writable && (
        <FormSheetSave
          main={{ icon: PlusIcon, label: TRADE_WORDS.buy.name }}
          onSave={() => onOpen('buy')}
          second={[
            {
              icon: MinusIcon,
              label: TRADE_WORDS.sell.name,
              variant: 'secondary',
              onClick: () => onOpen('sell'),
            },
            {
              icon: PencilIcon,
              label: 'Modifier',
              variant: 'secondary',
              onClick: () => onOpen('line'),
            },
          ]}
        />
      )}
    </>
  )
}

/** What was asked of it; ‹ and a save go back to the title. */
function TitleFormPage({
  form,
  accountId,
  line,
  today,
  onBack,
}: {
  form: TitleForm
  accountId: string
  line: PositionLineDto
  today: string
  onBack: () => void
}): ReactNode {
  const closed = (open: boolean) => !open && onBack()
  if (form === 'price')
    return <PriceSheet open onOpenChange={closed} line={line} today={today} />
  if (form === 'line')
    return (
      <LineEditor
        open
        onOpenChange={closed}
        accountId={accountId}
        line={line}
      />
    )
  return (
    <TradeSheet
      accountId={accountId}
      line={line}
      side={form}
      onClose={onBack}
    />
  )
}
