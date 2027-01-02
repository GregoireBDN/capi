import { currentMonth } from '@capi/shared/calendar'
import { paidAhead } from '@capi/shared/owed'
import {
  comingLines,
  comingWhen,
  defaultTicks,
  refundSlices,
  transferRecap,
  wayWords,
} from '@capi/shared/transfer-recap'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  HandCoins,
} from 'lucide-react-native'
import type { ComponentProps } from 'react'
import { View } from 'react-native'
import { SliceBar } from '#/amount/SliceBar'
import type { ContactOwedDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { deep, useTheme } from '#/lib/theme'
import { TILE } from '#/nav/head-places'
import { PageHeader } from '#/nav/PageHeader'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { T } from '#/ui/T'
import { shortCents } from './format'
import { openRefund } from './open'
import { PersonDisc } from './PersonDisc'
import { payAheadQuery } from './queries'

interface Refund {
  net: number
  /** The charges to come counted in `net`, signed like it. */
  coming: number
  /** When it falls: « le 5 janv. ». */
  when: string | null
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
      when: null,
    }
  const recap = transferRecap(data, charges, {
    ticks: defaultTicks(comingLines(charges)),
    from: `${currentMonth()}-01`,
  })
  return {
    net: recap.netCents,
    coming: recap.tickedCents,
    when: comingWhen(recap.ticked, shortDay),
  }
}

/**
 * The top of a person's page (the owner's « Sans carte », 2026-12-30, after
 * he found the blue card of #1213 « trop extravagante »): the screen's big
 * figure on the page, the refund's own total (the
 * charges to come included), a thick bar saying what is open today
 * and what is to come and when, then « Voir le remboursement ».
 * Nothing open and nothing to come: « Tout est déjà payé »; what they sent
 * ahead reads « 30 € déjà avancé ».
 */
export function Summary({ data }: { data: ContactOwedDto }) {
  const theme = useTheme()
  const { name } = data.contact
  const refund = useRefund(data)
  const { net, when } = refund
  const ahead = paidAhead(data.expected)
  if (net === 0 && when === null)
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
  return (
    <BigFigure value={shortCents(Math.abs(net))}>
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
          compact
          label="Voir le remboursement"
          icon={HandCoins}
          onPress={() => openRefund(data.contact.id)}
        />
      </View>
    </BigFigure>
  )
}

/** The page's header, « Vous doit » under the person's name. */
export function PersonHeader({
  data,
  back,
  main,
}: { data: ContactOwedDto } & Pick<
  ComponentProps<typeof PageHeader>,
  'back' | 'main'
>) {
  const { name } = data.contact
  const way = wayWords(useRefund(data)) ?? undefined
  return (
    <PageHeader
      title={name}
      subtitle={way}
      words={way}
      // Their tile is the way back, with the small « ‹ ».
      picture={<PersonDisc name={name} size={TILE} tile />}
      back={back}
      main={main}
    />
  )
}

/**
 * What the figure is made of, in one thick bar with its amounts inside (the
 * owner's « une barre un peu épaisse », 2026-12-31): what is open today,
 * then the charges to come, pale, with their day.
 */
function Made({ refund }: { refund: Refund }) {
  const theme = useTheme()
  const slices = refundSlices(refund.net, refund.coming, {
    text: shortCents,
    when: refund.when,
  })
  if (slices.length === 0) return null
  return (
    <SliceBar
      row
      slices={slices}
      color={theme.primary}
      oweColor={deep(theme.primary)}
      mark={({ owe }, size, color) => (
        <Way owe={owe} size={size} color={color} />
      )}
      label={slices.map(({ text }) => text).join(', ')}
    />
  )
}

/**
 * Which way a part of the figure goes (the owner's « Une flèche »,
 * 2026-12-31): ↙ it comes in, ↗ it goes to them.
 */
function Way({
  owe,
  size,
  color,
}: {
  owe?: boolean
  size: number
  color: string
}) {
  const Arrow = owe ? ArrowUpRight : ArrowDownLeft
  return <Arrow size={size * 1.05} color={color} strokeWidth={2.6} />
}
