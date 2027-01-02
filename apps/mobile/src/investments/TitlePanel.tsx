import { currentDay } from '@capi/shared/calendar'
import { TITLE_PRICE, titleCard } from '@capi/shared/title-card'
import type { TITLES_IN } from '@capi/shared/titles'
import { TRADE_WORDS } from '@capi/shared/trades'
import type { TradeSide } from '@capi/shared/trades'
import { Minus, Pencil, Plus, Tag } from 'lucide-react-native'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import Animated, { FadeInLeft, FadeInRight } from 'react-native-reanimated'
import type { PositionLineDto, PositionsDto } from '#/api/types.gen'
import { ChoiceField } from '#/amount/ChoiceField'
import { MoneyCard } from '#/amount/MoneyCard'
import { MoneyPage } from '#/amount/MoneyPage'
import { haptic } from '#/lib/haptics'
import { HoldingWorth } from '#/steps/HoldingAmount'
import { Button } from '#/ui/Button'
import { KeyboardDock } from '#/ui/KeyboardDock'
import { KeyPair, usePairFits } from '#/ui/KeyPair'
import { LineForm } from './LinePanel'
import { PriceForm } from './PricePanel'
import { titleBadge } from './TitleBadge'
import { TradeForm } from './TradePanel'

/** What a title can turn to, each a page of its panel. */
type TitleForm = TradeSide | 'price' | 'line'

/** The room the keys take at the panel's foot: two rows, or three. */
const FOOT = { pair: 160, stacked: 220 }

interface Held {
  accountId: string
  where: keyof typeof TITLES_IN
  /** The title as the account holds it now. */
  line: PositionLineDto
  data: PositionsDto
  /** Not an archived account. */
  writable: boolean
}

/**
 * A title held in a PEA or a compte-titres (#1956, after the owner's « pas
 * clair » on the one that unfolded in the list), the same as the web: the
 * card of every panel, its value, what it gained, how many and what was
 * paid; then its price, a field one can tap, and « Acheté », « Vendu »,
 * « Modifier ». Each is a page of the same panel, back to the title once
 * saved; the panel closes when the title is sold whole or taken off.
 */
export function TitlePanel({
  accountId,
  isin,
  data,
  ...held
}: Omit<Held, 'line'> & { isin: string }) {
  const line = data.lines.find((one) => one.isin === isin)
  // Still drawn while the panel closes.
  const [last, setLast] = useState(line)
  if (line && line !== last) setLast(line)
  const [form, setForm] = useState<TitleForm | null>(null)
  const [turned, setTurned] = useState(false)
  const gone = line === undefined
  useEffect(() => {
    if (gone) router.back()
  }, [gone])
  if (!last) return null
  const turn = (next: TitleForm | null) => {
    setTurned(true)
    setForm(next)
  }
  // One page at a time, each with its keys at the panel's foot: a form comes
  // in from the right, the title back from the left.
  const entering = (form ? FadeInRight : FadeInLeft).duration(200)
  return (
    <Animated.View
      key={form ?? 'title'}
      entering={turned ? entering : undefined}
      style={{ flex: 1 }}
    >
      {form ? (
        <TitleFormPage
          form={form}
          accountId={accountId}
          where={held.where}
          line={last}
          lines={data.lines}
          onBack={() => turn(null)}
        />
      ) : (
        <TitlePage {...held} data={data} line={last} onOpen={turn} />
      )}
    </Animated.View>
  )
}

/** The title itself: what it is worth and why, then what can be done. */
function TitlePage({
  where,
  line,
  data,
  writable,
  onOpen,
}: Omit<Held, 'accountId'> & { onOpen: (form: TitleForm) => void }) {
  const { name, code, worthCents, gain, facts, price } = titleCard(
    line,
    { totalCents: data.totals.pricedValueCents, where },
    currentDay(),
  )
  const priced = price && { label: TITLE_PRICE.label, value: price.value }
  const pair = usePairFits()
  const open = (form: TitleForm) => () => {
    haptic.open()
    onOpen(form)
  }
  return (
    <>
      <MoneyPage foot={writable ? (pair ? FOOT.pair : FOOT.stacked) : 40}>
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
            icon={Tag}
            value={price?.value ?? TITLE_PRICE.none}
            note={price?.day}
            hint={price === null}
            onOpen={() => onOpen('price')}
          />
        )}
      </MoneyPage>
      {writable && (
        <KeyboardDock solid>
          <Button
            icon={Plus}
            label={TRADE_WORDS.buy.name}
            onPress={open('buy')}
          />
          <KeyPair>
            <Button
              kind="card"
              icon={Minus}
              label={TRADE_WORDS.sell.name}
              onPress={open('sell')}
            />
            <Button
              kind="card"
              icon={Pencil}
              label="Modifier"
              onPress={open('line')}
            />
          </KeyPair>
        </KeyboardDock>
      )}
    </>
  )
}

/** What was asked of it; ‹ and a save go back to the title. */
function TitleFormPage({
  form,
  accountId,
  where,
  line,
  lines,
  onBack,
}: Pick<Held, 'accountId' | 'where' | 'line'> & {
  form: TitleForm
  lines: readonly PositionLineDto[]
  onBack: () => void
}) {
  if (form === 'price')
    return <PriceForm line={line} today={currentDay()} onBack={onBack} />
  if (form === 'line')
    return (
      <LineForm
        accountId={accountId}
        kind={where}
        line={line}
        lines={lines}
        onBack={onBack}
      />
    )
  return (
    <TradeForm accountId={accountId} line={line} side={form} onBack={onBack} />
  )
}
