import { TESTER_SIGN_UP } from '@capi/shared/privacy'
import type { TesterSeen } from '@capi/shared/privacy'
import {
  Clock,
  Flag,
  Lock,
  Pointer,
  TriangleAlert,
  User,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { pale, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { useInk } from './ink'
import { Key } from './parts'
import { Drifts, Rise } from './Stage'

const WIDEST = 460
const DISC = 72
const RING = 5

const SEEN_ICONS: Record<TesterSeen, LucideIcon> = {
  name: User,
  step: Flag,
  time: Clock,
  blocked: TriangleAlert,
}

/**
 * What a tester is told before the account exists (#1523), on a screen of its
 * own in the welcome's blue, as on the web (the owner, 2026-12-29): why, what
 * the person who invites looks at, what stays the tester's, then « D'accord »
 * opens the account.
 */
export function TesterStep({
  name,
  invitedBy,
  onNext,
}: {
  name: string
  invitedBy: string | null
  onNext: () => void
}) {
  const ink = useInk()
  const insets = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, backgroundColor: ink.page, overflow: 'hidden' }}>
      <Drifts />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          alignSelf: 'center',
          width: '100%',
          maxWidth: WIDEST,
          justifyContent: 'space-between',
          gap: 16,
          paddingHorizontal: 20,
          paddingTop: insets.top + 20,
          paddingBottom: insets.bottom + 14,
        }}
      >
        <Rise at={0}>
          <Why invitedBy={invitedBy} />
        </Rise>
        <Rise at={1}>
          <View style={{ gap: 10, paddingTop: DISC / 2 }}>
            <Seen name={name} />
            <Own />
          </View>
        </Rise>
        <Rise at={2}>
          <View style={{ gap: 10 }}>
            <Key label={TESTER_SIGN_UP.go} onPress={onNext} />
            <T size={16} color={ink.soft} style={{ textAlign: 'center' }}>
              {TESTER_SIGN_UP.refuse}
            </T>
          </View>
        </Rise>
      </ScrollView>
    </View>
  )
}

function Why({ invitedBy }: { invitedBy: string | null }) {
  const ink = useInk()
  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <T
        size={37}
        weight={700}
        color={ink.text}
        accessibilityRole="header"
        maxFontSizeMultiplier={1.1}
        style={{ textAlign: 'center', letterSpacing: -1, lineHeight: 42 }}
      >
        {TESTER_SIGN_UP.title}
      </T>
      <T
        size={19}
        color={ink.soft}
        style={{ textAlign: 'center', maxWidth: 270 }}
      >
        {TESTER_SIGN_UP.why}
      </T>
      {invitedBy && (
        <T size={19} weight={600} color={ink.text}>
          {invitedBy}
        </T>
      )}
    </View>
  )
}

/** The white card under the friend's own initial: everything counted. */
function Seen({ name }: { name: string }) {
  const theme = useTheme()
  const ink = useInk()
  return (
    <Card style={{ padding: 12, paddingTop: DISC / 2 + RING + 6, gap: 8 }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          position: 'absolute',
          top: -DISC / 2,
          left: 0,
          right: 0,
          alignItems: 'center',
        }}
      >
        <View
          style={{
            width: DISC,
            height: DISC,
            borderRadius: DISC / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: ink.page,
            boxShadow: `0 0 0 ${RING}px ${ink.track}`,
          }}
        >
          <T size={32} weight={700} color={ink.text} maxFontSizeMultiplier={1}>
            {name.trim().charAt(0).toUpperCase()}
          </T>
        </View>
      </View>
      <T
        size={21}
        weight={700}
        accessibilityRole="header"
        style={{ textAlign: 'center', color: theme.foreground }}
      >
        {TESTER_SIGN_UP.seenTitle}
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TESTER_SIGN_UP.seen.map(({ key, label }) => (
          <Told key={key} icon={SEEN_ICONS[key]} label={label} />
        ))}
        <Told icon={Pointer} {...TESTER_SIGN_UP.used} />
      </View>
    </Card>
  )
}

/** One thing counted, two on a line; with a `note`, the whole width. */
function Told({
  icon: Icon,
  label,
  note,
}: {
  icon: LucideIcon
  label: string
  note?: string
}) {
  const theme = useTheme()
  return (
    <View
      accessible
      style={{
        flexGrow: 1,
        flexBasis: note ? '100%' : '40%',
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 11,
        paddingVertical: 8,
        borderRadius: radii.control,
        backgroundColor: pale(theme.primary, theme.card, theme),
      }}
    >
      <View style={{ flexShrink: 0 }}>
        <Icon size={19} color={theme.primary} />
      </View>
      <View style={{ flexShrink: 1 }}>
        <T size={16} weight={600}>
          {label}
        </T>
        {note && (
          <T size={15} color={theme.muted}>
            {note}
          </T>
        )}
      </View>
    </View>
  )
}

function Own() {
  const ink = useInk()
  return (
    <View
      accessible
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: radii.card,
        backgroundColor: ink.veil,
      }}
    >
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: 21,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: ink.text,
        }}
      >
        <Lock size={21} color={ink.page} />
      </View>
      <View style={{ flexShrink: 1 }}>
        <T size={18} weight={600} color={ink.text}>
          {TESTER_SIGN_UP.own.label}
        </T>
        <T size={16} color={ink.soft}>
          {TESTER_SIGN_UP.own.note}
        </T>
      </View>
    </View>
  )
}
