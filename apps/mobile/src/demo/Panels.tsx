import type { DemoPanel } from '@capi/shared/guided-demo'
import {
  DEMO_BAKERY,
  DEMO_CATEGORIES,
  DEMO_CHOICES,
  DEMO_FRIENDS,
  DEMO_SHARED,
  DEMO_STATEMENT,
} from '@capi/shared/guided-demo-figures'
import type { DemoCategoryKey } from '@capi/shared/guided-demo-figures'
import { initials } from '@capi/shared/initials'
import { formatWholeEuros } from '@capi/shared/money'
import { Check, FileText, Users } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import type { ViewStyle } from 'react-native'
import Animated from 'react-native-reanimated'
import { categoryIcon } from '#/lib/icons'
import { ink, mix, SurfaceContext, useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { AskCapi } from './AskCapi'
import { OUT, Unfold, useLasts } from './motion'
import { ActionKey, Card, Line, S, Spot } from './parts'
import { useStage } from './use-stage'

const CONTENTS: Record<DemoPanel, () => ReactNode> = {
  files: Files,
  ask: AskCapi,
  category: Categories,
  share: Share,
}

/** The half panel over the page, which rises from the foot. */
export function Panel() {
  const theme = useTheme()
  const { scene, height } = useStage()
  const lasts = useLasts()
  const Content = scene.panel && CONTENTS[scene.panel]
  return (
    <SurfaceContext.Provider value="panel">
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: '#1a203266',
            opacity: scene.open ? 1 : 0,
            transitionProperty: 'opacity',
            transitionDuration: lasts(300),
          },
        ]}
      />
      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: scene.panel === 'ask' ? height * 0.9 : undefined,
          borderTopLeftRadius: 30,
          borderTopRightRadius: 30,
          paddingHorizontal: 18,
          paddingTop: 28,
          paddingBottom: 18,
          backgroundColor: theme.panel,
          transform: [{ translateY: scene.open ? 0 : height }],
          transitionProperty: 'transform',
          transitionDuration: lasts(420),
          transitionTimingFunction: OUT,
        }}
      >
        <View
          style={{
            position: 'absolute',
            top: 10,
            alignSelf: 'center',
            width: 40,
            height: 5,
            borderRadius: 3,
            backgroundColor: mix(theme.muted, theme.panel, 0.45),
          }}
        />
        {Content && <Content />}
      </Animated.View>
    </SurfaceContext.Provider>
  )
}

const Title = ({ children }: { children: string }) => (
  <S size={19} weight={600} style={{ textAlign: 'center', marginBottom: 14 }}>
    {children}
  </S>
)

/** A phone's own files, the statement first. */
function Files() {
  const theme = useTheme()
  const disc = <Disc icon={FileText} color={theme.chart1} size={40} />
  return (
    <>
      <Title>Tes fichiers</Title>
      <Card>
        <Spot name="file">
          <Line disc={disc} label={DEMO_STATEMENT.file} />
        </Spot>
        <View style={{ opacity: 0.45 }}>
          <Line disc={disc} label={DEMO_STATEMENT.other} />
        </View>
      </Card>
    </>
  )
}

/** The baker's category, one of six. */
function Categories() {
  return (
    <>
      <Title>{DEMO_BAKERY}</Title>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {DEMO_CHOICES.map((key, at) =>
          at === 0 ? (
            <Spot key={key} name="pick" style={HALF}>
              <Choice of={key} first />
            </Spot>
          ) : (
            <View key={key} style={HALF}>
              <Choice of={key} />
            </View>
          ),
        )}
      </View>
    </>
  )
}

const HALF: ViewStyle = { flexBasis: '45%', flexGrow: 1 }

function Choice({
  of,
  first = false,
}: {
  of: DemoCategoryKey
  first?: boolean
}) {
  const theme = useTheme()
  const { scene } = useStage()
  const { name, color, icon } = DEMO_CATEGORIES[of]
  const Icon = categoryIcon(icon)
  const on = first && scene.picked
  return (
    <View
      style={{
        minHeight: 56,
        borderRadius: 19,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
        backgroundColor: on ? color : theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <Icon size={22} color={on ? '#ffffff' : ink(color, theme)} />
      <S size={17} color={on ? '#ffffff' : undefined}>
        {name}
      </S>
    </View>
  )
}

/** An expense paid for someone too: who, and each one's half. */
function Share() {
  const theme = useTheme()
  const { scene, tiny } = useStage()
  const { label, cents, partCents } = DEMO_SHARED
  const half = (who: string, mine: boolean) => (
    <View
      style={{
        flex: 1,
        height: 44,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: mine
          ? theme.primary
          : mix(theme.primary, theme.card, 0.25),
      }}
    >
      <S size={16} weight={600} color={mine ? theme.onPrimary : undefined}>
        {who} {formatWholeEuros(partCents)}
      </S>
    </View>
  )
  return (
    <>
      <Title>{label}</Title>
      {!tiny && (
        <S
          size={50}
          weight="figure"
          style={{ textAlign: 'center', marginBottom: 14 }}
        >
          {formatWholeEuros(-cents)}
        </S>
      )}
      <Card style={{ marginBottom: 16 }}>
        <Line
          disc={<Disc icon={Users} color={theme.chart7} size={40} />}
          label="J’ai payé pour quelqu’un"
          end={<Switch on={scene.forSomeone} />}
        />
        <Unfold open={scene.forSomeone}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'center',
              gap: 12,
              paddingTop: 6,
              paddingBottom: 12,
            }}
          >
            {DEMO_FRIENDS.map((name, at) =>
              at === 0 ? (
                <Spot key={name} name="friend">
                  <Friend name={name} on={scene.friend} />
                </Spot>
              ) : (
                <Friend key={name} name={name} on={false} />
              ),
            )}
          </View>
        </Unfold>
        <Unfold open={scene.friend}>
          <View
            style={{
              flexDirection: 'row',
              gap: 4,
              paddingHorizontal: 14,
              paddingBottom: 12,
            }}
          >
            {half('Toi', true)}
            {half(DEMO_FRIENDS[0], false)}
          </View>
        </Unfold>
      </Card>
      <ActionKey name="save" icon={Check} label="Enregistrer" />
    </>
  )
}

function Friend({ name, on }: { name: string; on: boolean }) {
  const theme = useTheme()
  return (
    <View
      style={{
        width: 88,
        borderRadius: 20,
        paddingVertical: 10,
        alignItems: 'center',
        gap: 6,
        backgroundColor: on
          ? mix(theme.primary, theme.card, 0.15)
          : 'transparent',
      }}
    >
      <Disc letters={initials(name)} color={theme.primary} solid size={40} />
      <S size={16}>{name}</S>
    </View>
  )
}

function Switch({ on }: { on: boolean }) {
  const theme = useTheme()
  const lasts = useLasts()
  return (
    <Spot
      name="for-someone"
      style={{
        width: 48,
        height: 28,
        borderRadius: 14,
        padding: 3,
        backgroundColor: on ? theme.primary : theme.track,
      }}
    >
      <Animated.View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          backgroundColor: '#ffffff',
          transform: [{ translateX: on ? 20 : 0 }],
          transitionProperty: 'transform',
          transitionDuration: lasts(200),
        }}
      />
    </Spot>
  )
}
