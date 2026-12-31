import { currentMonth, formatMonth } from '@capi/shared/calendar'
import { pictureBlocks } from '@capi/shared/recap-layout'
import type { PictureBlock, PictureLine } from '@capi/shared/recap-layout'
import type { TransferRecap } from '@capi/shared/transfer-recap'
import { View } from 'react-native'
import type { ViewInstance } from 'react-native'
import type { Ref } from 'react'
import wordmark from '../../assets/brand/wordmark.png'
import { categoryIcon } from '#/lib/icons'
import { Shine, WhoPays } from '#/owed/PictureBlue'
import { Image } from '#/ui/covered'
import { T } from '#/ui/T'

/*
 * The refund as the picture the owner sends to the person (#1178): always
 * light, whatever the phone's theme, and its amounts in full whatever
 * « Mode discret » says: he shares them on purpose. Written in the first
 * person, as he sends it: « Camille → Moi ».
 */
const WHITE = '#ffffff'
const INK = '#0f172a'
const MUTED = '#64748b'
const CARD = '#f1f3f6'
const GREEN = '#15803d'
const ORANGE = '#c2410c'
const FALLBACK = '#94a3b8'

const euros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
})
const wholeEuros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
})
const CENTS = 100

/** « 12,50 € », « 475 € »: never masked, at the picture's edge only. */
const plain = (cents: number) =>
  (cents % CENTS === 0 ? wholeEuros : euros).format(Math.abs(cents) / CENTS)
const signed = (cents: number) => `${cents < 0 ? '−' : '+'}${plain(cents)}`

/**
 * What « Partager l’image » sends, and what the panel shows under the key:
 * Capi's name and the month, the blue card with the transfer to make, then
 * a grey card per block with its lines (the same grouped, « CAF ×4 »).
 */
export function RecapPicture({
  recap,
  name,
  ref,
}: {
  recap: TransferRecap
  name: string
  ref: Ref<ViewInstance>
}) {
  const blocks = pictureBlocks(recap, name, 'group')
  const net = recap.netCents
  return (
    <View
      ref={ref}
      // Kept by the phone as one view, so that it can be captured.
      collapsable={false}
      accessible
      accessibilityLabel={`L’image pour ${name}`}
      style={{ padding: 16, gap: 12, backgroundColor: WHITE }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Image
          source={wordmark}
          resizeMode="contain"
          style={{ width: 42, height: 26 }}
        />
        <P size={13} weight={500} color={MUTED}>
          {formatMonth(currentMonth())}
        </P>
      </View>
      <View style={{ borderRadius: 26, overflow: 'hidden', padding: 18 }}>
        <Shine id="recap-blue" />
        <P
          size={12}
          weight={600}
          color="#ffffffcc"
          style={{ letterSpacing: 1.5 }}
        >
          {net === 0 ? 'QUITTES' : 'VIREMENT À FAIRE'}
        </P>
        <P size={52} weight="figure" color={WHITE}>
          {plain(net)}
        </P>
        {net !== 0 && <WhoPays name={name} theyPay={net > 0} me="Moi" />}
      </View>
      {blocks.map((block) => (
        <Block key={block.title} block={block} />
      ))}
    </View>
  )
}

/** The picture's text: never scaled by the phone's text size, never masked. */
function P(props: React.ComponentProps<typeof T>) {
  return <T {...props} allowFontScaling={false} numberOfLines={1} />
}

function Block({ block }: { block: PictureBlock }) {
  return (
    <View
      style={{
        borderRadius: 18,
        paddingHorizontal: 14,
        paddingTop: 14,
        paddingBottom: 8,
        backgroundColor: CARD,
      }}
    >
      <View
        style={{
          gap: 10,
          paddingBottom: 6,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <P size={14} weight={600} color={INK} style={{ flex: 1 }}>
          {block.title}
        </P>
        <P size={15} weight={700} color={block.cents < 0 ? ORANGE : GREEN}>
          {signed(block.cents)}
        </P>
      </View>
      {block.lines.map((line) => (
        <Line key={line.key} line={line} />
      ))}
    </View>
  )
}

function Line({ line }: { line: PictureLine }) {
  const Icon = categoryIcon(line.icon)
  const tone = line.color ?? FALLBACK
  return (
    <View
      style={{
        height: 42,
        gap: 12,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {line.rest ? (
        <View style={{ width: 28 }} />
      ) : (
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 9,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: `${tone}26`,
          }}
        >
          <Icon size={15} color={tone} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <P size={14} weight={500} color={line.rest ? MUTED : INK}>
          {line.count > 1 ? `${line.name} ×${line.count}` : line.name}
        </P>
        <P size={12} color={MUTED}>
          {line.when}
        </P>
      </View>
      <P size={14} weight={500} color={line.rest ? MUTED : INK}>
        {signed(line.cents)}
      </P>
    </View>
  )
}
