import { ArrowLeftRight, CheckCheck, Tag, X, Zap } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { bulkKeys } from '@capi/shared/transaction-selection'
import type { TransactionDto } from '#/api/types.gen'
import { pale, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { BAR_HEIGHT, barFoot } from '#/ui/TabBar'
import { T, TIGHT_TEXT } from '#/ui/T'
import type { BulkKey } from './bulk'

const TILE = 44
const GAP = 8
const PAD = 8
const WIDEST = 360
/** Up to this width, « Exceptionnelle » needs the bar wider and its word smaller. */
const NARROW = 360

/** What the bar covers above the tab bar's room: the list ends above it. */
export const SELECTION_ROOM = PAD * 2 + TILE * 3 + GAP * 2 - BAR_HEIGHT

/**
 * One action of the bar: its icon then one word, from the left, on a pale
 * blue tile. One that cannot act is plain grey, never a washed-out blue
 * (the owner on the web's, 2026-12-27).
 */
function Tile({
  icon: Icon,
  label,
  hint,
  disabled = false,
  on = false,
  onPress,
}: {
  icon: LucideIcon
  label: string
  /** Why it cannot act, for VoiceOver. */
  hint?: string
  disabled?: boolean
  /** Every ticked operation already carries it. */
  on?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const narrow = useWindowDimensions().width <= NARROW
  const ink = disabled ? theme.muted : theme.primary
  return (
    <Press
      sink={0.95}
      accessibilityLabel={label}
      accessibilityHint={disabled ? hint : undefined}
      accessibilityState={{ disabled, selected: on }}
      disabled={disabled}
      onPress={onPress}
      style={{
        flex: 1,
        height: TILE,
        borderRadius: radii.control,
        paddingHorizontal: narrow ? 8 : 10,
        gap: narrow ? 5 : 6,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: disabled
          ? theme.skeleton
          : pale(theme.primary, theme.card, theme),
        boxShadow: on ? `inset 0 0 0 2px ${theme.primary}` : undefined,
      }}
    >
      <Icon size={narrow ? 16 : 17} color={ink} strokeWidth={2.2} />
      <T
        size={narrow ? 14 : 14.5}
        weight={600}
        color={ink}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ flex: 1 }}
      >
        {label}
      </T>
    </Press>
  )
}

/**
 * The bar of a selection (#1510), in the tab bar's place: ✕ and
 * « 3 sélectionnées », then four tiles of one width in two columns, all the
 * same pale blue (the owner's « 2 · Quatre tuiles », as on the web).
 */
export function SelectionBar({
  selected,
  onKey,
  onClear,
}: {
  selected: readonly TransactionDto[]
  onKey: (key: BulkKey) => void
  onClear: () => void
}) {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  const edge = useWindowDimensions().width <= NARROW ? 8 : 12
  const can = bulkKeys(selected)
  const many = selected.length > 1
  return (
    <Animated.View
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(140)}
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: edge,
        right: edge,
        bottom: barFoot(bottom),
        alignItems: 'center',
      }}
    >
      <View
        accessibilityRole="toolbar"
        accessibilityLabel="Actions groupées"
        style={{
          width: '100%',
          maxWidth: WIDEST,
          padding: PAD,
          gap: GAP,
          borderRadius: radii.card,
          backgroundColor: theme.card,
          boxShadow: theme.floating,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <RoundKey
            label="Désélectionner"
            icon={X}
            kind="band"
            onPress={onClear}
          />
          <T
            size={17}
            weight={600}
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
            accessibilityLabel={`${selected.length} ${
              many ? 'opérations sélectionnées' : 'opération sélectionnée'
            }`}
            accessibilityLiveRegion="polite"
            style={{ flex: 1 }}
          >
            {`${selected.length} ${many ? 'sélectionnées' : 'sélectionnée'}`}
          </T>
        </View>
        <View style={{ flexDirection: 'row', gap: GAP }}>
          <Tile
            icon={Tag}
            label="Catégorie"
            onPress={() => onKey('category')}
          />
          <Tile
            icon={ArrowLeftRight}
            label="Type"
            hint="Le type vient de la catégorie : classe-les plutôt"
            disabled={!can.kind}
            onPress={() => onKey('kind')}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: GAP }}>
          <Tile
            icon={Zap}
            label="Exceptionnelle"
            on={can.allOneOff}
            onPress={() => onKey('oneOff')}
          />
          <Tile
            icon={CheckCheck}
            label="Revue"
            hint="Aucune n’attend d’être revue"
            disabled={!can.review}
            onPress={() => onKey('review')}
          />
        </View>
      </View>
    </Animated.View>
  )
}
