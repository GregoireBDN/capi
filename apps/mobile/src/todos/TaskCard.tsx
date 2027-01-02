import type { PanelFact } from '@capi/shared/panel-facts'
import { ActivityIndicator, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { haptic } from '#/lib/haptics'
import { pale, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { useTaskPlace } from './task-place'

const KEY = 54

/** The main key of a task, and the pale one beside it: they share the row. */
export function TaskKey({
  label,
  soft = false,
  busy = false,
  disabled = false,
  onPress,
}: {
  label: string
  soft?: boolean
  busy?: boolean
  disabled?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const ink = soft ? theme.primary : theme.onPrimary
  return (
    <Press
      disabled={busy || disabled}
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled }}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: KEY,
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: KEY / 2,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.5 : 1,
        backgroundColor: soft
          ? pale(theme.primary, theme.card, theme)
          : theme.primary,
      }}
    >
      {busy ? (
        <ActivityIndicator color={ink} />
      ) : (
        <T
          size={18}
          weight={600}
          color={ink}
          numberOfLines={2}
          style={{ textAlign: 'center' }}
        >
          {label}
        </T>
      )}
    </Press>
  )
}

/** The keys of a card, side by side. */
export const TaskKeys = ({ children }: { children: ReactNode }) => (
  <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
    {children}
  </View>
)

/** How many wait, pale like the badge. */
function Count({ value }: { value: number }) {
  const theme = useTheme()
  return (
    <View
      accessible
      accessibilityLabel={`${value} à faire`}
      style={{
        position: 'absolute',
        top: 18,
        right: 18,
        height: 30,
        minWidth: 38,
        paddingHorizontal: 11,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pale(theme.primary, theme.card, theme),
      }}
    >
      <T
        size={16}
        weight={700}
        color={theme.primary}
        tabular
        allowFontScaling={false}
      >
        {value > 99 ? '99+' : value}
      </T>
    </View>
  )
}

/** What is known beside the figure, a line each. */
function Facts({ facts }: { facts: readonly PanelFact[] }) {
  const theme = useTheme()
  if (facts.length === 0) return null
  return (
    <View style={{ alignSelf: 'stretch', gap: 9, paddingHorizontal: 5 }}>
      {facts.map(({ label, value }) => (
        <View
          key={label}
          accessible
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <T size={17} color={theme.muted} style={{ flexShrink: 1 }}>
            {label}
          </T>
          <T size={17} weight={600} tabular numberOfLines={1}>
            {value}
          </T>
        </View>
      ))}
    </View>
  )
}

/**
 * The white card of a task (#1868, the owner's « fait sur place »): its round
 * badge, its name and its figure in the middle, then what is done on the
 * spot; « Plus tard » under it. The web's `TaskCard` on a phone.
 */
export function TaskCard({
  icon,
  badge,
  name,
  onOpen,
  sub,
  figure,
  facts = [],
  count = 0,
  items,
  children,
}: {
  /** The card's icon, when it is not the task's own. */
  icon?: LucideIcon
  /** A logo in the place of the round badge. */
  badge?: ReactNode
  /** What it is about: a merchant, an account. The task's name without. */
  name?: string
  /** Opens it whole: its panel. */
  onOpen?: () => void
  sub?: string
  /** An amount written, or the field it is typed in. */
  figure?: ReactNode
  facts?: readonly PanelFact[]
  /** How many wait in this task. */
  count?: number
  items?: readonly { id: string }[]
  children?: ReactNode
}) {
  const theme = useTheme()
  const { task, later } = useTaskPlace()
  const title = (
    <T
      size={24}
      weight={600}
      accessibilityRole={onOpen ? undefined : 'header'}
      numberOfLines={3}
      style={{ textAlign: 'center' }}
    >
      {name ?? task.title}
    </T>
  )
  return (
    <View style={{ gap: 6 }}>
      <Card style={{ padding: 20, gap: 15, alignItems: 'center' }}>
        {count > 1 && <Count value={count} />}
        {badge ?? (
          <Disc icon={icon ?? task.icon} color={theme.primary} size={62} />
        )}
        <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: 3 }}>
          {onOpen ? (
            <Press
              sink={0.98}
              hitSlop={8}
              onPress={() => {
                haptic.open()
                onOpen()
              }}
            >
              {title}
            </Press>
          ) : (
            title
          )}
          {sub && (
            <T size={17} color={theme.muted} style={{ textAlign: 'center' }}>
              {sub}
            </T>
          )}
        </View>
        {typeof figure === 'string' ? <Figure>{figure}</Figure> : figure}
        <Facts facts={facts} />
        {children}
      </Card>
      <Press
        onPress={() => {
          haptic.key()
          later(items)
        }}
        style={{
          alignSelf: 'center',
          minHeight: 48,
          paddingHorizontal: 22,
          justifyContent: 'center',
        }}
      >
        <T size={18} weight={600} color={theme.primary}>
          Plus tard
        </T>
      </Press>
    </View>
  )
}

function Figure({ children }: { children: string }) {
  return (
    <T
      size={62}
      weight="figure"
      tabular
      maxFontSizeMultiplier={1}
      adjustsFontSizeToFit
      numberOfLines={1}
      style={{ alignSelf: 'stretch', textAlign: 'center' }}
    >
      {children}
    </T>
  )
}

/** The room a task takes while what it holds is read. */
export function TaskWaiting() {
  const theme = useTheme()
  const { task } = useTaskPlace()
  return (
    <View
      accessible
      accessibilityLabel={`Chargement : ${task.title}`}
      style={{ height: 340, borderRadius: 26, backgroundColor: theme.skeleton }}
    />
  )
}
