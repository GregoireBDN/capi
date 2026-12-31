import { currentMonth } from '@capi/shared/calendar'
import { paidAhead } from '@capi/shared/owed'
import {
  comingLines,
  defaultTicks,
  refundPart,
  refundSplit,
  transferRecap,
} from '@capi/shared/transfer-recap'
import { useQuery } from '@tanstack/react-query'
import { Check, HandCoins } from 'lucide-react-native'
import { View } from 'react-native'
import type { ContactOwedDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { Meter } from '#/ui/Meter'
import { T } from '#/ui/T'
import { shortCents } from './format'
import { openRefund } from './open'
import { payAheadQuery } from './queries'

interface Refund {
  net: number
  /** The charges to come counted in `net`, signed like it. */
  coming: number
  until: string | null
}

/**
 * The transfer the refund asks for, the same figure as the web page's
 * (#1213): what is open today plus every charge to come this month, and the
 * day of the last one. What is open today while the charges load.
 */
function useRefund(data: ContactOwedDto): Refund {
  const charges = useQuery(payAheadQuery(data.contact.id)).data?.charges
  if (!charges)
    return {
      net: data.contact.owedToMeCents - data.contact.iOweCents,
      coming: 0,
      until: null,
    }
  const recap = transferRecap(data, charges, {
    ticks: defaultTicks(comingLines(charges)),
    from: `${currentMonth()}-01`,
  })
  const until =
    recap.ticked
      .map((line) => line.date)
      .sort()
      .at(-1) ?? null
  return { net: recap.netCents, coming: recap.tickedCents, until }
}

/**
 * The top of a person's page (the owner's « Sans carte », 2026-12-30, after
 * he found the blue card of #1213 « trop extravagante »): the screen's big
 * figure on the page, « Camille vous doit », the refund's own total (the
 * charges to come included), a bar and one line saying what is open today
 * and what is to come up to which day, then « Voir le remboursement ».
 * Nothing open and nothing to come: « Tout est déjà payé »; what they sent
 * ahead reads « 30 € déjà avancé ».
 */
export function Summary({ data }: { data: ContactOwedDto }) {
  const theme = useTheme()
  const { name } = data.contact
  const refund = useRefund(data)
  const { net, until } = refund
  const ahead = paidAhead(data.expected)
  if (net === 0 && until === null)
    return (
      <View
        accessible
        accessibilityLabel={`${name}, tout est déjà payé`}
        style={{
          gap: 10,
          paddingHorizontal: 5,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.primary,
          }}
        >
          <Check size={22} color={theme.onPrimary} strokeWidth={3} />
        </View>
        <T size={23} weight={700} style={{ flexShrink: 1 }}>
          Tout est déjà payé
        </T>
      </View>
    )
  const label =
    net === 0
      ? 'Quittes'
      : net < 0
        ? `Vous devez à ${name}`
        : `${name} vous doit`
  return (
    <BigFigure label={label} value={shortCents(Math.abs(net))}>
      <Made refund={refund} />
      {ahead && (
        <View
          style={{
            alignSelf: 'flex-start',
            maxWidth: '100%',
            marginHorizontal: 5,
            paddingHorizontal: 14,
            paddingVertical: 6,
            borderRadius: 99,
            gap: 6,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: theme.band,
          }}
        >
          <Check size={16} color={theme.muted} strokeWidth={2.6} />
          <T
            size={15.5}
            color={theme.muted}
            tabular
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {`${shortCents(ahead.cents)} déjà avancé`}
          </T>
        </View>
      )}
      <View style={{ marginTop: 6 }}>
        <Button
          label="Voir le remboursement"
          icon={HandCoins}
          onPress={() => openRefund(data.contact.id)}
        />
      </View>
    </BigFigure>
  )
}

/**
 * What the figure is made of: the part open today solid, the charges to
 * come pale after it, and both in one line with the day it goes up to.
 */
function Made({ refund }: { refund: Refund }) {
  const theme = useTheme()
  const split = refundSplit(refund.net, refund.coming)
  const until = refund.until ? `jusqu’au ${shortDay(refund.until)}` : null
  if (!split)
    return until ? (
      <T size={14.5} color={theme.muted} style={{ marginHorizontal: 5 }}>
        {until}
      </T>
    ) : null
  return (
    <View style={{ gap: 8, marginHorizontal: 5 }}>
      {split.sameWay && (
        <Meter
          value={split.todayCents}
          coming={split.comingCents}
          max={split.todayCents + split.comingCents}
        />
      )}
      <T size={14.5} color={theme.muted} tabular>
        <T size={14.5} weight={600} tabular>
          {refundPart(split.todayCents, shortCents)}
        </T>
        {' aujourd’hui · '}
        <T size={14.5} weight={600} tabular>
          {refundPart(split.comingCents, shortCents)}
        </T>
        {` à venir${until ? `, ${until}` : ''}`}
      </T>
    </View>
  )
}
