import { Repeat, User } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import { centsToInput } from '@capi/shared/amounts'
import {
  monthDayLabel,
  nextMonthDay,
  repeatDayOf,
} from '@capi/shared/monthly-charges'
import { formatCents } from '@capi/shared/money'
import { shortDay } from '#/lib/days'
import { pale, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { SwitchRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import type { StepKeys } from '@capi/shared/step-keys'
import { MoneyFigure } from '#/amount/MoneyFigure'
import { StepDisc, useStepRoom } from '#/ui/StepDisc'
import type { Draft } from './draft'
import { PersonDisc } from '#/owed/PersonDisc'

/** Half the bill, the default, to a big table. */
const PEOPLE_MIN = 2
const PEOPLE_MAX = 20
/** Faces on the row at most, « +3 » included. */
const FACES_MAX = 4
const FACE = 46
const FACE_GAP = 4
/** The faces, or « Parts égales » once typed: the card never moves. */
const PEOPLE_ROOM = 96
/** The panel's and the card's margins, both sides. */
const AROUND = 60

/** Me in orange (I owe), who paid, one more, then « +3 ». */
function Faces({ payer, count }: { payer: string; count: number }) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const gaps = FACE_GAP * (FACES_MAX - 1)
  const room = width - AROUND - useStepRoom().room - gaps
  const size = Math.min(FACE, Math.floor(room / FACES_MAX))
  const others = count - 2
  const shown = count <= FACES_MAX ? others : FACES_MAX - 3
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: 'row', gap: FACE_GAP }}
    >
      <Disc icon={User} color={theme.chart4} solid size={size} />
      <PersonDisc name={payer} size={size} />
      {Array.from({ length: shown }, (_, index) => (
        <Disc key={index} icon={User} color={theme.muted} size={size} />
      ))}
      {others > shown && (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pale(theme.muted, theme.background, theme),
          }}
        >
          <T
            size={17}
            weight={600}
            color={theme.muted}
            allowFontScaling={false}
          >
            +{others - shown}
          </T>
        </View>
      )}
    </View>
  )
}

/**
 * « Ma part » of what someone else paid (#1270, the owner's « Les
 * visages »): one white card with my part as its big figure, typed over,
 * then the faces of who shared the bill between − and + (#1691); under it
 * « Chaque mois » (#1027).
 */
export function MyPart({
  draft,
  payer,
  billCents,
  mine,
  onChange,
}: {
  draft: Draft
  payer: string
  billCents: number
  /** My part in cents, as counted or typed. */
  mine: number
  onChange: (change: Partial<Draft>) => void
}) {
  const theme = useTheme()
  const { partPeople: people, date } = draft
  const count = people ?? PEOPLE_MIN
  const over = mine > billCents
  const text =
    people === null ? draft.partTyped : mine > 0 ? centsToInput(mine) : ''
  const { gap } = useStepRoom()
  const keys: StepKeys = {
    less: { label: 'Une personne de moins', off: count <= PEOPLE_MIN },
    more: { label: 'Une personne de plus', off: count >= PEOPLE_MAX },
    onStep: (by) => onChange({ partPeople: count + by }),
  }
  return (
    <>
      <Card style={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: 18 }}>
        <MoneyFigure
          label="Ma part"
          value={text}
          error={over}
          onChange={(partTyped) => onChange({ partPeople: null, partTyped })}
        />
        <T
          size={16.5}
          color={over ? theme.destructive : theme.muted}
          accessibilityLiveRegion="polite"
          style={{ textAlign: 'center' }}
        >
          {over ? 'plus que l’addition' : `sur ${formatCents(billCents)}`}
        </T>
        <View
          style={{
            height: PEOPLE_ROOM,
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 8,
          }}
        >
          {people === null ? (
            <TextLink
              label="Parts égales"
              onPress={() => onChange({ partPeople: PEOPLE_MIN })}
            />
          ) : (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap }}>
                <StepDisc by={-1} {...keys} />
                <Faces payer={payer} count={count} />
                <StepDisc by={1} {...keys} />
              </View>
              <T size={16.5} weight={600} accessibilityLiveRegion="polite">
                {count} personnes
              </T>
            </>
          )}
        </View>
      </Card>
      <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
        <SwitchRow
          icon={Repeat}
          color={theme.chart7}
          label={
            draft.monthly
              ? `Chaque mois, ${monthDayLabel(repeatDayOf(date))}`
              : 'Chaque mois'
          }
          value={draft.monthly}
          onChange={(monthly) => onChange({ monthly })}
        />
        {draft.monthly && (
          <View style={{ paddingBottom: 10 }}>
            <ChoiceTiles
              value={draft.startsNext ? 'next' : 'this'}
              onChange={(from) => onChange({ startsNext: from === 'next' })}
              options={[
                { value: 'this', label: `Dès le ${shortDay(date)}` },
                {
                  value: 'next',
                  label: `Dès le ${shortDay(nextMonthDay(date))}`,
                },
              ]}
            />
          </View>
        )}
      </Card>
    </>
  )
}
