import { eurosInWords } from '@capi/shared/amount-in-words'
import { formatWholeEuros } from '@capi/shared/money'
import { barOf } from '@capi/shared/payslip-cascade'
import { formatShortDay } from '@capi/shared/period'
import { Check, ChevronRight, ReceiptText } from 'lucide-react-native'
import { useId } from 'react'
import { StyleSheet, View } from 'react-native'
import { Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg'
import type { PayslipDto } from '#/api/types.gen'
import { mix, useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

const WHITE = '#ffffff'
const PALE = '#ffffffcc'
const RADIUS = 22

/** The cheque's blue paper: lighter at the top left, deeper at the bottom right. */
function Paper({ color }: { color: string }) {
  // A browser looks a gradient up by its id in the whole page.
  const id = useId()
  return (
    <Svg
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={mix(color, WHITE, 0.8)} />
          <Stop offset="0.55" stopColor={color} />
          <Stop offset="1" stopColor={mix(color, '#000000', 0.7)} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  )
}

/** A line of the stub: what the gross lost, or the gross itself. */
function StubLine({ label, amount }: { label: string; amount: string }) {
  return (
    <View>
      <T size={13} color={PALE} numberOfLines={1}>
        {label}
      </T>
      <T
        size={15}
        weight={700}
        tabular
        color={WHITE}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {amount}
      </T>
    </View>
  )
}

/**
 * The month's pay as a blue cheque (« C · Bleu Capi », #1095): a stub on
 * the left lists what the gross lost on the way (contributions, tax, meal
 * vouchers) over the gross; the cheque says the net paid in large, written
 * out under it, and « reçu le 28 » once its bank row is linked; « Voir la
 * fiche » opens the payslip. Information only, like the rest of the page.
 */
export function PayCheque({
  payslip,
  onOpen,
}: {
  payslip: PayslipDto
  onOpen: () => void
}) {
  const theme = useTheme()
  const { paid, contributions, resto, tax } = barOf(payslip)
  const stub = [
    { label: 'Cotisations', cents: contributions },
    { label: 'Impôt', cents: tax },
    { label: 'Resto', cents: resto },
  ].filter((line) => line.cents > 0)
  const received = payslip.transaction
    ? `reçu le ${formatShortDay(payslip.transaction.bookingDate)}`
    : null
  return (
    <View
      style={{
        flexDirection: 'row',
        overflow: 'hidden',
        borderRadius: RADIUS,
        boxShadow: theme.shadow,
      }}
    >
      <Paper color={theme.primary} />
      <View
        accessible
        accessibilityLabel={[
          ...stub.map(
            (line) => `${line.label} moins ${formatWholeEuros(line.cents)}`,
          ),
          `Brut ${formatWholeEuros(payslip.grossCents)}`,
        ].join(', ')}
        style={{
          width: '28%',
          minWidth: 96,
          gap: 8,
          paddingVertical: 16,
          paddingHorizontal: 12,
          backgroundColor: '#0000001f',
          // The perforation between stub and cheque.
          borderRightWidth: 2,
          borderRightColor: '#ffffff80',
          borderStyle: 'dotted',
        }}
      >
        {stub.map((line) => (
          <StubLine
            key={line.label}
            label={line.label}
            amount={`−${formatWholeEuros(line.cents)}`}
          />
        ))}
        <View style={{ flex: 1, minHeight: 4 }} />
        <StubLine label="Brut" amount={formatWholeEuros(payslip.grossCents)} />
      </View>
      <View style={{ flex: 1, padding: 16, paddingLeft: 14 }}>
        <View
          accessible
          accessibilityLabel={[
            `Net payé ${formatWholeEuros(paid)}`,
            ...(received ? [received] : []),
          ].join(', ')}
        >
          <T size={13} color={PALE} numberOfLines={1}>
            Payez contre ce chèque
          </T>
          <T
            size={46}
            color={WHITE}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={TIGHT_TEXT}
            weight="figure"
            style={{ marginTop: 2 }}
          >
            {formatWholeEuros(paid)}
          </T>
          <T size={13} color={PALE} style={{ marginTop: 4 }}>
            {eurosInWords(Math.round(paid / 100))}
          </T>
        </View>
        <View
          style={{
            flex: 1,
            minHeight: 12,
            gap: 8,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
          }}
        >
          {received ? (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                minHeight: 44,
                gap: 5,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <Check size={15} color={WHITE} strokeWidth={3} />
              <T size={14} weight={700} color={WHITE} numberOfLines={1}>
                {received}
              </T>
            </View>
          ) : (
            // Not on the account yet: « Reçu ? » under the calendar asks.
            <View />
          )}
          <Press
            sink={0.97}
            accessibilityLabel="Voir la fiche"
            onPress={onOpen}
            style={{
              minHeight: 44,
              borderRadius: 22,
              paddingHorizontal: 14,
              gap: 6,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: '#ffffff33',
              borderWidth: 1,
              borderColor: '#ffffff59',
            }}
          >
            <ReceiptText size={17} color={WHITE} />
            <T size={16} weight={700} color={WHITE} numberOfLines={1}>
              Voir la fiche
            </T>
            <ChevronRight size={17} color={WHITE} />
          </Press>
        </View>
      </View>
    </View>
  )
}
