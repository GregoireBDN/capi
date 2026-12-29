import { Pencil, Repeat, User } from 'lucide-react-native'
import { useRef } from 'react'
import { useWindowDimensions, View } from 'react-native'
import type { TextInputInstance } from 'react-native'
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
import { RoundKey } from '#/ui/RoundKey'
import { SwitchRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import { StepDisc, useStepSize } from '#/ui/StepDisc'
import { AmountField } from './AmountField'
import type { Draft } from './draft'
import { PersonDisc } from '#/owed/PersonDisc'

/** Half the bill, the default, to a big table. */
const PEOPLE_MIN = 2
const PEOPLE_MAX = 20
/** Faces on the row at most, « +3 » included. */
const FACES_MAX = 4
const FACE = 46
const FACE_GAP = 4
/** The panel's margins and what parts the faces from the keys. */
const AROUND = 56

/** Me in orange (I owe), who paid, one more, then « +3 ». */
function Faces({ payer, count }: { payer: string; count: number }) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const room = width - AROUND - 2 * useStepSize() - FACE_GAP * (FACES_MAX - 1)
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
 * visages »): my part large, typed over with the pencil, then − and + around
 * the faces of who shared the bill, and « Chaque mois » (#1027).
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
  const input = useRef<TextInputInstance>(null)
  const { partPeople: people, date } = draft
  const count = people ?? PEOPLE_MIN
  const over = mine > billCents
  const text =
    people === null ? draft.partTyped : mine > 0 ? centsToInput(mine) : ''
  const color = over ? theme.destructive : theme.foreground
  const step = (next: number) => onChange({ partPeople: next })
  return (
    <>
      <View style={{ alignItems: 'center', gap: 2, paddingTop: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AmountField
            ref={input}
            label="Ma part"
            value={text}
            size={48}
            color={color}
            onChange={(partTyped) => onChange({ partPeople: null, partTyped })}
          />
          <T size={48} weight={700} color={color}>
            €
          </T>
          <RoundKey
            label="Taper ma part"
            icon={Pencil}
            kind="card"
            onPress={() => input.current?.focus()}
          />
        </View>
        <T
          size={16.5}
          color={over ? theme.destructive : theme.muted}
          accessibilityLiveRegion="polite"
        >
          {over ? 'plus que l’addition' : `sur ${formatCents(billCents)}`}
        </T>
      </View>
      {people === null ? (
        <TextLink
          label="Parts égales"
          onPress={() => onChange({ partPeople: PEOPLE_MIN })}
        />
      ) : (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
          }}
        >
          <StepDisc
            onPage
            text="−1"
            label="Une personne de moins"
            disabled={count <= PEOPLE_MIN}
            onPress={() => step(count - 1)}
          />
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Faces payer={payer} count={count} />
            <T size={16.5} weight={600} accessibilityLiveRegion="polite">
              {count} personnes
            </T>
          </View>
          <StepDisc
            onPage
            text="+1"
            label="Une personne de plus"
            disabled={count >= PEOPLE_MAX}
            onPress={() => step(count + 1)}
          />
        </View>
      )}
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
