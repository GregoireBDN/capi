import { typedQuantity } from '@capi/shared/holding'
import type { ReactNode } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { AmountField } from '#/add/AmountField'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { Failure, Key, Title } from './parts'
import { Foot, KeyPair, Rise } from './layout'

/** The disc of what is counted, and the white ring around it. */
export const HOLDING_BADGE = 76
const RING = 5

/** The figure's size: smaller as the quantity grows, on one line. */
const sizeOf = (typed: string, wide: number) =>
  Math.max(
    Math.min(74, Math.round((wide * 1.15) / Math.max(typed.length, 1))),
    22,
  )

/** The room around the figure: the card's sides, and its unit. */
const AROUND = 150

/**
 * « Combien tu en as ? » (#1955, the owner's « Un par un », 2027-01-01):
 * one big figure on a white card, for a share, a fund or a coin chosen just
 * before. Its badge straddles the top of the card; `children` are the rows
 * under the figure (`HoldingRow`): what one is worth, and all of them.
 */
export function HoldingAmount({
  title = 'Combien tu en as\u00a0?',
  badge,
  name,
  unit,
  value,
  onChange,
  children,
  addLabel = 'Ajouter',
  onAdd,
  onBack,
  onRemove,
  disabled = false,
  busy = false,
  failure = null,
  keys = true,
}: {
  /** Null in a panel, which names itself. */
  title?: string | null
  /** What is counted, in a disc of `HOLDING_BADGE`. */
  badge: ReactNode
  name: string
  /** « titres », « BTC ». */
  unit: string
  /** The quantity as typed. */
  value: string
  onChange: (value: string) => void
  children?: ReactNode
  addLabel?: string
  onAdd: () => void
  /** Left out in a panel, whose way back is at its top. */
  onBack?: () => void
  /** Takes it off the list; left out while it is not on it. */
  onRemove?: () => void
  /** Nothing to add yet. */
  disabled?: boolean
  busy?: boolean
  /** What went wrong, in a few words. */
  failure?: string | null
  /** False in a panel, whose own foot has them. */
  keys?: boolean
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const half = HOLDING_BADGE / 2 + RING
  return (
    <>
      {title && (
        <Rise at={0}>
          <Title title={title} />
        </Rise>
      )}
      <Rise at={1}>
        <Card
          style={{
            marginTop: half,
            paddingTop: half + 8,
            paddingHorizontal: 20,
            paddingBottom: 12,
          }}
        >
          <View
            style={{
              position: 'absolute',
              top: -half,
              alignSelf: 'center',
              padding: RING,
              borderRadius: half,
              backgroundColor: theme.card,
            }}
          >
            {badge}
          </View>
          <T
            size={20}
            weight={600}
            numberOfLines={2}
            style={{ textAlign: 'center' }}
          >
            {name}
          </T>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'baseline',
              justifyContent: 'center',
              gap: 10,
              paddingVertical: 14,
            }}
          >
            <AmountField
              autoFocus
              label={`Quantité, ${name}`}
              value={value}
              onChange={onChange}
              read={typedQuantity}
              size={sizeOf(value, width - AROUND)}
              weight="figure"
              color={value ? theme.foreground : theme.muted}
            />
            <T weight={600} color={theme.muted}>
              {unit}
            </T>
          </View>
          {children}
        </Card>
      </Rise>
      <Failure>{failure}</Failure>
      {keys && (
        <AmountKeys
          addLabel={addLabel}
          onAdd={onAdd}
          onBack={onBack}
          onRemove={onRemove}
          disabled={disabled}
          busy={busy}
        />
      )}
    </>
  )
}

/** « Retirer » over « Retour » and « Ajouter », those the screen has. */
function AmountKeys({
  addLabel,
  onAdd,
  onBack,
  onRemove,
  disabled,
  busy,
}: {
  addLabel: string
  onAdd: () => void
  onBack?: () => void
  onRemove?: () => void
  disabled: boolean
  busy: boolean
}) {
  return (
    <Foot>
      {onRemove && (
        <Key quiet label="Retirer" disabled={busy} onPress={onRemove} />
      )}
      <KeyPair
        back={
          onBack && (
            <Key quiet label="Retour" disabled={busy} onPress={onBack} />
          )
        }
        on={
          <Key
            label={addLabel}
            busy={busy}
            disabled={disabled}
            onPress={onAdd}
          />
        }
      />
    </Foot>
  )
}

/** One row under the figure: « Prix d’un titre », « En tout ». */
export function HoldingRow({
  label,
  children,
}: {
  label: string
  /** Its value: a text, or a field. */
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
      }}
    >
      <T color={theme.muted}>{label}</T>
      {typeof children === 'string' ? (
        <T weight={600} tabular numberOfLines={1} style={{ flexShrink: 1 }}>
          {children}
        </T>
      ) : (
        children
      )}
    </View>
  )
}
