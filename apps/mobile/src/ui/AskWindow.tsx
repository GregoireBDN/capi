import { QUESTION_TONES } from '@capi/shared/questions'
import type { Question } from '@capi/shared/questions'
import { ArrowRight, Plus, Trash2, X } from 'lucide-react-native'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Platform, Pressable, StyleSheet, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { FullWindowOverlay } from 'react-native-screens'
import { askedStore, forgetAsked } from '#/lib/ask'
import type { Asked, AskedLook, AskedMove, AskedTaken } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { SurfaceContext, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Button } from './Button'
import { Disc } from './Disc'
import { usePairFits } from './KeyPair'
import { Press } from './Press'
import { SettingTile } from './SettingTile'
import { T } from './T'
import { QUESTION_ICONS } from './question-icons'

const DISC = 80
const BADGE = 34
const WIDEST = 400
const LEAVES_IN_MS = 140
const SPRING = { mass: 0.6, stiffness: 320, damping: 24 }

const BADGES = { delete: Trash2, stop: X, do: null }

/** Its disc, or what goes with it, or where its content goes. */
function Art({ asked }: { asked: Asked }) {
  const theme = useTheme()
  const { question, move, taken } = asked
  if (move) return <Move move={move} />
  if (taken) return <Taken taken={taken} />
  return <AskedDisc look={lookOf(asked, theme)} act={question.act} />
}

/** The icons of what goes off with it, greyed, rather than a sentence. */
function Taken({ taken: { label, parts } }: { taken: AskedTaken }) {
  const theme = useTheme()
  return (
    <View
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        columnGap: 10,
        rowGap: 16,
      }}
    >
      {parts.map(({ glyph, name }) => (
        <View
          key={name}
          accessible
          style={{ width: 88, alignItems: 'center', gap: 8 }}
        >
          <SettingTile glyph={glyph} color={theme.muted} size={52} />
          <T size={15} color={theme.muted} style={{ textAlign: 'center' }}>
            {name}
          </T>
        </View>
      ))}
    </View>
  )
}

function lookOf({ question, look }: Asked, theme: Theme): AskedLook {
  if (look) return look
  const tone = QUESTION_TONES[question.subject]
  return {
    icon: QUESTION_ICONS[question.subject],
    color: tone === 'primary' ? theme.primary : theme[`chart${tone}`],
  }
}

/** The thing's icon on its colour, a small red bin or cross on its edge. */
function AskedDisc({ look, act }: { look: AskedLook; act: Question['act'] }) {
  const theme = useTheme()
  const Badge = BADGES[act]
  return (
    <View style={{ width: DISC, height: DISC }}>
      <Disc icon={look.icon} color={look.color} solid size={DISC} />
      {Badge && (
        <View
          style={{
            position: 'absolute',
            right: -10,
            bottom: -8,
            width: BADGE + 8,
            height: BADGE + 8,
            borderRadius: BADGE / 2 + 4,
            borderWidth: 4,
            borderColor: theme.panel,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.destructive,
          }}
        >
          <Badge size={18} color={theme.onDestructive} strokeWidth={2.2} />
        </View>
      )}
    </View>
  )
}

function Name({ text, color }: { text: string; color?: string }) {
  return (
    <T
      size={16}
      weight={600}
      color={color}
      numberOfLines={2}
      style={{ textAlign: 'center' }}
    >
      {text}
    </T>
  )
}

/** Its disc, an arrow with how much moves, the place chosen or « Choisir ». */
function Move({ move }: { move: AskedMove }) {
  const theme = useTheme()
  const { from, to, count, label, onChoose } = move
  const end = { flex: 1, alignItems: 'center', gap: 9 } as const
  return (
    <View style={{ flexDirection: 'row', alignSelf: 'stretch' }}>
      <View style={end}>
        <AskedDisc look={from} act="delete" />
        <Name text={from.name} />
      </View>
      <View
        style={{
          height: DISC,
          minWidth: 56,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <T size={15.5} weight={600} color={theme.muted} tabular>
          {new Intl.NumberFormat('fr-FR').format(count)}
        </T>
        <ArrowRight size={28} color={theme.muted} />
      </View>
      <Press
        accessibilityLabel={`${label} : ${to?.name ?? 'Choisir'}`}
        onPress={() => {
          haptic.open()
          forgetAsked()
          onChoose()
        }}
        style={end}
      >
        {to ? (
          <AskedDisc look={to} act="do" />
        ) : (
          <View
            style={{
              width: DISC,
              height: DISC,
              borderRadius: DISC / 2,
              borderWidth: 3,
              borderColor: theme.primary,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.card,
            }}
          >
            <Plus size={32} color={theme.primary} strokeWidth={2.4} />
          </View>
        )}
        <Name
          text={to?.name ?? 'Choisir'}
          color={to ? undefined : theme.primary}
        />
      </Press>
    </View>
  )
}

/** One centred line, or a list, each line cut at the window's edge. */
function About({ text }: { text: string }) {
  const theme = useTheme()
  const lines = text.split('\n')
  return lines.map((line, index) => (
    <T
      key={index}
      size={17}
      color={theme.muted}
      numberOfLines={lines.length > 1 ? 1 : 3}
      style={{ textAlign: 'center' }}
    >
      {line}
    </T>
  ))
}

/** Side by side, or on a small phone the action over « Annuler ». */
function Keys({ asked }: { asked: Asked }) {
  const row = usePairFits()
  const { question, move, disabled = false, run } = asked
  const { action, cancel = 'Annuler', act } = question
  const answer = (then?: () => void) => () => {
    forgetAsked()
    then?.()
  }
  return (
    <View
      style={{
        gap: 10,
        marginTop: 24,
        alignSelf: 'stretch',
        flexDirection: row ? 'row' : 'column-reverse',
      }}
    >
      <View style={row && { flex: 1 }}>
        <Button
          kind="quiet"
          label={cancel}
          onPress={() => {
            haptic.key()
            answer()()
          }}
        />
      </View>
      <View style={row && { flex: 1 }}>
        <Button
          kind={act === 'do' ? 'solid' : 'danger'}
          icon={act === 'delete' ? Trash2 : undefined}
          label={action}
          disabled={disabled || move?.to === null}
          onPress={answer(run)}
        />
      </View>
    </View>
  )
}

/** The window itself, without its motion (the gallery draws it still). */
export function AskCard({ asked }: { asked: Asked }) {
  return (
    <SurfaceContext.Provider value="panel">
      <Card asked={asked} />
    </SurfaceContext.Provider>
  )
}

function Card({ asked }: { asked: Asked }) {
  const theme = useTheme()
  const { question } = asked
  return (
    <View
      accessibilityViewIsModal
      onAccessibilityEscape={forgetAsked}
      style={{
        width: '100%',
        maxWidth: WIDEST,
        borderRadius: 32,
        padding: 20,
        paddingTop: 30,
        alignItems: 'center',
        backgroundColor: theme.panel,
        boxShadow: theme.floating,
      }}
    >
      <Art asked={asked} />
      <T
        size={24}
        weight={600}
        accessibilityRole="header"
        style={{ textAlign: 'center', marginTop: 18 }}
      >
        {question.title}
      </T>
      {question.about && (
        <View style={{ marginTop: 6, gap: 2, alignSelf: 'stretch' }}>
          <About text={question.about} />
        </View>
      )}
      <Keys asked={asked} />
    </View>
  )
}

/**
 * Where `ask` shows its question, in the middle of the screen over a veil:
 * a tap beside it answers no. On an iPhone a half panel lies over the app's
 * own views: the window lies above them all, as the bubbles do.
 */
export function AskWindow() {
  const asked = useSyncExternalStore(askedStore.subscribe, askedStore.read)
  // Kept while it leaves: the overlay goes with its last question.
  const [drawn, setDrawn] = useState<Asked | null>(null)
  if (asked && asked !== drawn) setDrawn(asked)
  useEffect(() => {
    if (asked) return
    const gone = setTimeout(() => setDrawn(null), LEAVES_IN_MS)
    return () => clearTimeout(gone)
  }, [asked])
  if (!drawn) return null
  const window = <Window asked={drawn} leaving={asked === null} />
  if (Platform.OS !== 'ios') return window
  return (
    <FullWindowOverlay>
      <GestureHandlerRootView style={{ flex: 1 }}>
        {window}
      </GestureHandlerRootView>
    </FullWindowOverlay>
  )
}

function Window({ asked, leaving }: { asked: Asked; leaving: boolean }) {
  const shown = useSharedValue(0)
  const scale = useSharedValue(0.94)
  useEffect(() => {
    shown.value = withTiming(leaving ? 0 : 1, { duration: LEAVES_IN_MS })
    scale.value = leaving
      ? withTiming(0.96, { duration: LEAVES_IN_MS })
      : withSpring(1, SPRING)
  }, [leaving, shown, scale])
  const veil = useAnimatedStyle(() => ({ opacity: shown.value }))
  const card = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ scale: scale.value }],
  }))
  return (
    <View
      // Leaving, it no longer holds the page under it.
      pointerEvents={leaving ? 'none' : 'auto'}
      style={[
        StyleSheet.absoluteFill,
        { alignItems: 'center', justifyContent: 'center', padding: 22 },
      ]}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: 'rgba(15, 20, 35, 0.38)' },
          veil,
        ]}
      >
        <Pressable
          accessible={false}
          style={{ flex: 1 }}
          onPress={forgetAsked}
        />
      </Animated.View>
      <Animated.View
        style={[{ width: '100%', alignItems: 'center' }, card]}
        pointerEvents="box-none"
      >
        <AskCard asked={asked} />
      </Animated.View>
    </View>
  )
}
