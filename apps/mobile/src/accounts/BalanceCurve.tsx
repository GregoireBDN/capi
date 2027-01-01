import { ADD_STATEMENT } from '@capi/shared/account-page'
import type { CurvePoint } from '@capi/shared/account-page'
import { FileUp } from 'lucide-react-native'
import { View } from 'react-native'
import type { ViewStyle } from 'react-native'
import { mix, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { CURVE_PAD, TouchCurve } from '#/ui/TouchCurve'

/** The statement an account misses: why, and how to add it. */
interface StatementGap {
  /** « les opérations s’arrêtent au 12 oct. » */
  why: string
  /** Without it the account is archived: the gap only says. */
  onImport?: () => void
}

/**
 * The balance's month ends as a curve a finger reads. While a statement is
 * missing (#1902, the owner's « Courbe coupée »), the curve stops short and
 * the pale days after it are the key that adds it; without a curve to cut,
 * they are the whole card.
 */
export function BalanceCurve({
  points,
  active,
  onActive,
  gap,
}: {
  points: CurvePoint[]
  active: number | null
  onActive: (index: number | null) => void
  gap: StatementGap | null
}) {
  const curve = points.length > 0
  if (!curve && !gap) return null
  return (
    <Card style={{ flexDirection: 'row' }}>
      {curve && (
        <View
          style={{
            flex: 1,
            paddingVertical: 18,
            paddingLeft: 16,
            paddingRight: gap ? 0 : 16,
            // The last dot sits on the edge where the days stop.
            marginRight: gap ? -CURVE_PAD : 0,
            zIndex: 1,
          }}
        >
          <TouchCurve
            label="Solde en fin de mois"
            points={points}
            active={active}
            onActive={onActive}
          />
        </View>
      )}
      {gap && <Gap {...gap} alone={!curve} />}
    </Card>
  )
}

function Gap({
  why,
  onImport,
  alone,
}: StatementGap & {
  /** No curve beside it: a row on the whole card. */
  alone: boolean
}) {
  const theme = useTheme()
  const words = onImport ? ADD_STATEMENT : 'Relevé manquant'
  const place: ViewStyle = {
    width: alone ? '100%' : '37%',
    minHeight: 72,
    gap: alone ? 12 : 8,
    padding: 10,
    flexDirection: alone ? 'row' : 'column',
    alignItems: 'center',
    justifyContent: 'center',
    borderTopRightRadius: radii.card,
    borderBottomRightRadius: radii.card,
    borderTopLeftRadius: alone ? radii.card : 0,
    borderBottomLeftRadius: alone ? radii.card : 0,
    backgroundColor: mix(theme.primary, theme.card, 0.15),
  }
  const text = (
    <T
      size={16.5}
      weight={600}
      color={theme.primary}
      maxFontSizeMultiplier={TIGHT_TEXT}
      style={{ textAlign: 'center', maxWidth: alone ? undefined : 90 }}
    >
      {words}
    </T>
  )
  if (!onImport)
    return (
      <View accessible accessibilityLabel={`${words}, ${why}`} style={place}>
        {text}
      </View>
    )
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`${words}, ${why}`}
      onPress={onImport}
      style={place}
    >
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 26,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.primary,
        }}
      >
        <FileUp size={22} color={theme.onPrimary} strokeWidth={2.2} />
      </View>
      {text}
    </Press>
  )
}
