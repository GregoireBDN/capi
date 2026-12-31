import { currentMonth } from '@capi/shared/calendar'
import { paidAhead } from '@capi/shared/owed'
import {
  comingLines,
  defaultTicks,
  refundSlices,
  transferRecap,
} from '@capi/shared/transfer-recap'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  HandCoins,
  Wallet,
} from 'lucide-react-native'
import { View } from 'react-native'
import { SliceBar } from '#/amount/SliceBar'
import type { ContactOwedDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { deep, useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { T } from '#/ui/T'
import { shortCents } from './format'
import { PersonDisc } from './PersonDisc'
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
 * charges to come included), a thick bar saying what is open today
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
      <Made refund={refund} name={name} />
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
 * What the figure is made of, in one thick bar with its amounts inside (the
 * owner's « une barre un peu épaisse », 2026-12-31): what is open today,
 * then the charges to come, pale, and under its end the day they go up to.
 */
function Made({ refund, name }: { refund: Refund; name: string }) {
  const theme = useTheme()
  const slices = refundSlices(refund.net, refund.coming, {
    name,
    text: shortCents,
  })
  if (slices.length === 0) return null
  return (
    <View style={{ gap: 6 }}>
      <SliceBar
        row
        slices={slices}
        color={theme.primary}
        oweColor={deep(theme.primary)}
        mark={({ owe }, size, color) => (
          <Way owe={owe} name={name} size={size} color={color} />
        )}
        label={slices.map(({ text }) => text).join(', ')}
      />
      {refund.until && (
        <T
          size={14.5}
          color={theme.muted}
          style={{ marginHorizontal: 5, textAlign: 'right' }}
        >
          {`jusqu’au ${shortDay(refund.until)}`}
        </T>
      )}
    </View>
  )
}

/**
 * Where a part of the figure goes (the owner, 2026-12-31: « qu'on comprenne
 * bien que c'est pour elle et que c'est une rentrée d'argent »): ↗ and their
 * disc, or ↙ and a wallet, the owner's.
 */
function Way({
  owe,
  name,
  size,
  color,
}: {
  owe?: boolean
  name: string
  size: number
  color: string
}) {
  const Arrow = owe ? ArrowUpRight : ArrowDownLeft
  return (
    <>
      <Arrow size={size * 1.05} color={color} strokeWidth={2.6} />
      {owe ? (
        <PersonDisc name={name} size={size * 1.32} />
      ) : (
        <Wallet size={size * 1.05} color={color} strokeWidth={2.4} />
      )}
    </>
  )
}
