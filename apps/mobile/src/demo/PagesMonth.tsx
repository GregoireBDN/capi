import {
  DEMO_BAKERY,
  DEMO_BUDGET_LEFT_CENTS,
  DEMO_BUDGETS,
  DEMO_CATEGORIES,
  DEMO_OPERATIONS,
  DEMO_SORTED,
  DEMO_SPENDING,
  DEMO_SPENT_CENTS,
} from '@capi/shared/guided-demo-figures'
import { DEMO_COUNTS } from '@capi/shared/guided-demo'
import { DEMO_FIELDS } from '@capi/shared/guided-demo-words'
import { formatWholeEuros } from '@capi/shared/money'
import {
  ArrowLeftRight,
  ChartPie,
  FileUp,
  Plus,
  Search,
} from 'lucide-react-native'
import { View } from 'react-native'
import Animated from 'react-native-reanimated'
import { mix, useTheme } from '#/lib/theme'
import { OUT, Pops, useLasts } from './motion'
import {
  ActionKey,
  BIG,
  Card,
  CategoryDisc,
  Count,
  Label,
  Operation,
  PageName,
  PageTop,
  S,
  Spot,
} from './parts'
import { useStage } from './use-stage'

const MONTH = 'Décembre'

/** « Relevés »: where the statement is given. */
export function Statements() {
  const theme = useTheme()
  const { tight } = useStage()
  return (
    <>
      <PageTop icon={FileUp} title="Relevés" />
      <View
        style={{
          height: tight ? 176 : 238,
          marginBottom: 14,
          borderRadius: 28,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          backgroundColor: mix(theme.primary, theme.background, 0.1),
        }}
      >
        <View
          style={{
            width: 76,
            height: 76,
            borderRadius: 38,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.card,
            boxShadow: theme.shadow,
          }}
        >
          <FileUp size={36} color={theme.primary} />
        </View>
        <S size={21} weight={600}>
          Ton relevé de banque
        </S>
      </View>
      <ActionKey name="add" icon={Plus} label="Ajouter un relevé" />
    </>
  )
}

/** What is read in it, sorted one after the other. */
export function Sorted() {
  const { scene } = useStage()
  return (
    <>
      <PageTop icon={ArrowLeftRight} title="Opérations" note={MONTH} />
      <Count
        {...BIG}
        value={scene.read}
        ms={DEMO_COUNTS.read}
        format={String}
      />
      <Label style={{ marginBottom: 14 }}>dépenses lues</Label>
      {scene.listed > 0 && (
        <Card>
          {DEMO_SORTED.slice(0, scene.listed).map((row, at) => (
            <Pops key={row.label}>
              <Operation row={row} sorted={at < scene.sorted} missing="…" />
            </Pops>
          ))}
        </Card>
      )}
    </>
  )
}

/** The dashboard: the field one asks in, then where the money goes. */
export function Home() {
  const theme = useTheme()
  const { scene } = useStage()
  return (
    <>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 15,
          marginBottom: 16,
        }}
      >
        <View
          style={{
            width: 60,
            borderRadius: 15,
            overflow: 'hidden',
            alignItems: 'center',
            backgroundColor: theme.card,
            boxShadow: theme.shadow,
          }}
        >
          <View
            style={{
              alignSelf: 'stretch',
              alignItems: 'center',
              paddingVertical: 3,
              backgroundColor: theme.primary,
            }}
          >
            <S size={13} weight={700} color={theme.onPrimary}>
              DÉC.
            </S>
          </View>
          <S size={25} weight={700} style={{ paddingVertical: 5 }}>
            18
          </S>
        </View>
        <PageName title="Tableau de bord" note="Vendredi" />
      </View>
      <Spot
        name="ask"
        style={{
          height: 56,
          marginBottom: 20,
          borderRadius: 28,
          paddingHorizontal: 18,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          backgroundColor: theme.card,
          boxShadow: theme.shadow,
        }}
      >
        <Search size={22} color={theme.primary} />
        <S size={17} color={theme.muted}>
          {DEMO_FIELDS.capi}
        </S>
      </Spot>
      <Label>Dépensés en décembre</Label>
      <Count
        {...BIG}
        value={scene.filled ? DEMO_SPENT_CENTS : 0}
        ms={DEMO_COUNTS.spent}
        format={formatWholeEuros}
        style={{ marginBottom: 12 }}
      />
      {DEMO_SPENDING.map((spending) => (
        <Spending key={spending.category} {...spending} />
      ))}
    </>
  )
}

/** A category's line, filled with its colour as far as it weighs. */
function Spending({ category, cents }: (typeof DEMO_SPENDING)[number]) {
  const theme = useTheme()
  const { scene } = useStage()
  const lasts = useLasts()
  const { name, color } = DEMO_CATEGORIES[category]
  return (
    <View
      style={{
        height: 56,
        marginBottom: 10,
        borderRadius: 28,
        boxShadow: theme.shadow,
      }}
    >
      <View
        style={{
          flex: 1,
          borderRadius: 28,
          overflow: 'hidden',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingLeft: 8,
          paddingRight: 18,
          backgroundColor: theme.card,
        }}
      >
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            // Never narrower than the disc it starts under.
            minWidth: scene.filled ? 56 : 0,
            width: `${scene.filled ? (cents / DEMO_SPENDING[0].cents) * 100 : 0}%`,
            borderRadius: 28,
            backgroundColor: mix(color, theme.card, 0.52),
            transitionProperty: ['width', 'minWidth'],
            transitionDuration: lasts(1000),
            transitionTimingFunction: OUT,
          }}
        />
        <CategoryDisc of={category} />
        <S weight={600} style={{ flex: 1 }}>
          {name}
        </S>
        <Count
          weight={600}
          tabular
          value={scene.filled ? cents : 0}
          ms={DEMO_COUNTS.spent}
          format={formatWholeEuros}
        />
      </View>
    </View>
  )
}

/** Each of the baker's lines by its place among them, the first touched. */
const bakerAt = (at: number) =>
  DEMO_OPERATIONS.slice(0, at + 1).filter(({ label }) => label === DEMO_BAKERY)
    .length

/** The month's operations; the baker's take their category one by one. */
export function Operations() {
  const { scene } = useStage()
  return (
    <>
      <PageTop icon={ArrowLeftRight} title="Opérations" note={MONTH} />
      <Card>
        {DEMO_OPERATIONS.map((row, at) => {
          const baker = row.label === DEMO_BAKERY ? bakerAt(at) : 0
          const line = (
            <Operation
              key={at}
              row={row}
              sorted={baker === 0 || baker <= scene.fixed}
            />
          )
          const spot =
            baker === 1
              ? 'bakery'
              : row.category === 'restaurants'
                ? 'pizzeria'
                : null
          return spot ? (
            <Spot key={at} name={spot}>
              {line}
            </Spot>
          ) : (
            line
          )
        })}
      </Card>
    </>
  )
}

/** The budget the assistant wrote, each line coming up to its amount. */
export function Budget() {
  const { scene } = useStage()
  return (
    <>
      <PageTop icon={ChartPie} title="Budget" note={MONTH} />
      <Label>Reste à dépenser</Label>
      <Count
        {...BIG}
        value={scene.made ? DEMO_BUDGET_LEFT_CENTS : 0}
        ms={DEMO_COUNTS.spent}
        format={formatWholeEuros}
        style={{ marginBottom: 14 }}
      />
      {DEMO_BUDGETS.map((budget, at) => (
        <Limit key={budget.category} {...budget} at={at} />
      ))}
    </>
  )
}

function Limit({
  category,
  spentCents,
  limitCents,
  at,
}: (typeof DEMO_BUDGETS)[number] & { at: number }) {
  const theme = useTheme()
  const { scene, tight } = useStage()
  const lasts = useLasts()
  const { name, color } = DEMO_CATEGORIES[category]
  return (
    <Card
      style={{
        marginBottom: tight ? 8 : 10,
        paddingHorizontal: 16,
        paddingVertical: tight ? 9 : 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        opacity: scene.made ? 1 : 0.5,
      }}
    >
      <CategoryDisc of={category} />
      <View style={{ flex: 1, gap: 7 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <S weight={600}>{name}</S>
          <S weight={600} tabular color={theme.muted}>
            {scene.made ? formatWholeEuros(limitCents) : '…'}
          </S>
        </View>
        <View
          style={{
            height: 30,
            borderRadius: 10,
            overflow: 'hidden',
            backgroundColor: mix(color, theme.card, 0.2),
          }}
        >
          <Animated.View
            style={{
              height: '100%',
              width: `${scene.made ? (spentCents / limitCents) * 100 : 0}%`,
              borderRadius: 10,
              overflow: 'hidden',
              justifyContent: 'center',
              backgroundColor: color,
              transitionProperty: 'width',
              transitionDuration: lasts(700),
              transitionDelay: lasts(at * 120),
              transitionTimingFunction: OUT,
            }}
          >
            <S
              size={16}
              weight={600}
              color="#ffffff"
              numberOfLines={1}
              style={{ position: 'absolute', left: 12, width: 90 }}
            >
              {formatWholeEuros(spentCents)}
            </S>
          </Animated.View>
        </View>
      </View>
    </Card>
  )
}
