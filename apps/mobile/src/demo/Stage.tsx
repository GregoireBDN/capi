import { DEMO_TIGHT, DEMO_WIDTHS } from '@capi/shared/guided-demo'
import type { DemoPage, DemoTarget } from '@capi/shared/guided-demo'
import type { DemoPlay } from '@capi/shared/guided-demo-play'
import {
  ArrowLeftRight,
  ChartPie,
  Check,
  House,
  LayoutGrid,
  Plus,
  Search,
  Settings,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useCallback, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useTheme } from '#/lib/theme'
import { Name } from '#/ui/Wordmark'
import { Assistant } from './Assistant'
import { OUT, Pops, useLasts } from './motion'
import { Envelopes, Menu, Owed, Worth } from './PagesMenu'
import { Budget, Home, Operations, Sorted, Statements } from './PagesMonth'
import { Panel } from './Panels'
import { S, Spot } from './parts'
import { Pointer } from './Pointer'
import { StageContext, useStage } from './use-stage'
import type { Box } from './use-stage'

const PAGES: Record<Exclude<DemoPage, 'assistant'>, () => ReactNode> = {
  statements: Statements,
  sorted: Sorted,
  home: Home,
  budget: Budget,
  envelopes: Envelopes,
  operations: Operations,
  menu: Menu,
  owed: Owed,
  worth: Worth,
}

/** The case: its edge, and how round and how large it gets. */
const EDGE = 7
const WIDEST = 330
const TALLEST = 710
const TINY = 500

/**
 * Capi in small, as it is, with the finger that uses it: a picture, which
 * nothing on the page can reach. It is drawn at its real width, then made
 * as small as the case.
 */
export function Stage({
  play,
  turn,
  room,
}: {
  play: DemoPlay
  /** How many steps were opened so far. */
  turn: number
  /** What the page has for it. */
  room: { width: number; height: number }
}) {
  const theme = useTheme()
  const screen = useRef<Box>(null)
  const spots = useRef(new Map<DemoTarget, Box>())
  const place = useCallback((name: DemoTarget, spot: Box | null) => {
    if (spot) spots.current.set(name, spot)
    else spots.current.delete(name)
  }, [])
  const width = Math.min(WIDEST, room.width * 0.94, room.height * 0.85)
  const tall = Math.min(TALLEST, room.height)
  const scale = (width - 2 * EDGE) / DEMO_WIDTHS.phone
  const height = (tall - 2 * EDGE) / scale
  const stage = useMemo(
    () => ({
      play,
      height,
      tight: height < DEMO_TIGHT,
      tiny: height < TINY,
      place,
    }),
    [play, height, place],
  )
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{
        width,
        height: tall,
        borderRadius: Math.min(44, width * 0.134),
        boxShadow: '0 30px 50px -24px #061a52b3',
      }}
    >
      <View
        style={{
          flex: 1,
          overflow: 'hidden',
          borderRadius: Math.min(44, width * 0.134),
          borderWidth: EDGE,
          borderColor: '#14161c',
          backgroundColor: theme.background,
        }}
      >
        <StageContext value={stage}>
          <View
            ref={screen}
            collapsable={false}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: DEMO_WIDTHS.phone,
              height,
              overflow: 'hidden',
              transformOrigin: 'top left',
              transform: [{ scale }],
              backgroundColor: theme.background,
            }}
          >
            <Phone />
            {/* A step opens without the panel of the one before. */}
            <Panel key={turn} />
            <Kept />
            <Pointer screen={screen} spots={spots} />
          </View>
        </StageContext>
      </View>
    </View>
  )
}

/** « C'est retenu », said from the top. */
function Kept() {
  const theme = useTheme()
  const { scene } = useStage()
  const lasts = useLasts()
  return (
    <Animated.View
      style={{
        position: 'absolute',
        top: 14,
        alignSelf: 'center',
        height: 48,
        borderRadius: 24,
        paddingLeft: 8,
        paddingRight: 18,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: theme.foreground,
        transform: [{ translateY: scene.kept ? 0 : -80 }],
        transitionProperty: 'transform',
        transitionDuration: lasts(500),
        transitionTimingFunction: OUT,
      }}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.done,
        }}
      >
        <Check size={20} color={theme.onDone} />
      </View>
      <S size={16.5} weight={600} color={theme.background}>
        C’est retenu
      </S>
    </Animated.View>
  )
}

/** A phone: Capi's bar on top, the page, the tab bar over its end. */
function Phone() {
  const { scene } = useStage()
  const { page } = scene
  if (page === 'assistant') return <Assistant />
  const Shown = PAGES[page]
  return (
    <>
      <TopBar />
      <View style={{ paddingHorizontal: 20, paddingTop: 10 }}>
        <Pops key={page}>
          <Shown />
        </Pops>
      </View>
      <TabBar page={page} />
    </>
  )
}

function TopBar() {
  const theme = useTheme()
  return (
    <View
      style={{
        height: 58,
        paddingTop: 9,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
      }}
    >
      <View style={{ flex: 1, paddingLeft: 4 }}>
        <Name height={26} />
      </View>
      {[Search, Settings].map((Icon, at) => (
        <View
          key={at}
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.card,
            boxShadow: theme.shadow,
          }}
        >
          <Icon size={19} color={theme.foreground} />
        </View>
      ))}
    </View>
  )
}

const TABS: readonly { page: string; icon: LucideIcon; spot?: DemoTarget }[] = [
  { page: 'home', icon: House, spot: 'nav-home' },
  { page: 'budget', icon: ChartPie },
  { page: 'add', icon: Plus },
  { page: 'operations', icon: ArrowLeftRight, spot: 'nav-operations' },
  { page: 'menu', icon: LayoutGrid, spot: 'nav-menu' },
]

function TabBar({ page }: { page: DemoPage }) {
  const theme = useTheme()
  // The file just read is a list of operations.
  const shown = page === 'sorted' ? 'operations' : page
  const lit = TABS.some((tab) => tab.page === shown) ? shown : 'menu'
  return (
    <View
      style={{
        position: 'absolute',
        left: 14,
        right: 14,
        bottom: 13,
        height: 54,
        borderRadius: 27,
        padding: 5,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.card,
        boxShadow: theme.floating,
      }}
    >
      {TABS.map(({ page: to, icon: Icon, spot }) => {
        const adds = to === 'add'
        const inside = (
          <View
            style={{
              width: adds ? 42 : '100%',
              height: adds ? 42 : 44,
              borderRadius: 22,
              alignSelf: 'center',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: adds
                ? theme.primary
                : to === lit
                  ? theme.band
                  : 'transparent',
            }}
          >
            <Icon
              size={24}
              color={
                adds
                  ? theme.onPrimary
                  : to === lit
                    ? theme.primary
                    : theme.foreground
              }
            />
          </View>
        )
        return spot ? (
          <Spot key={to} name={spot} style={{ flex: 1 }}>
            {inside}
          </Spot>
        ) : (
          <View key={to} style={{ flex: 1 }}>
            {inside}
          </View>
        )
      })}
    </View>
  )
}
