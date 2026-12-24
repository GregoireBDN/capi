import { owedPeople } from '@capi/shared/dashboard'
import type { OwedPerson } from '@capi/shared/dashboard'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react-native'
import { View } from 'react-native'
import { owedQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PersonDisc } from '#/owed/PersonDisc'
import type { DashboardWidgetDto } from '#/api/types.gen'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'
import { FlowBar } from './FlowBar'
import { openPage } from './open'
import { Loading } from './Quiet'

const TITLE = {
  both: 'Argent dû',
  owed_to_me: 'On me doit',
  i_owe: 'Je dois',
} as const

/**
 * « Argent dû » (#359), drawn like « Le mois »: what comes back once both
 * sides are counted (green when I am owed more, never orange: #959), the
 * tug bar of what I am owed against what I owe, then a card for each of the
 * people with the most open. Never in the net worth. Nothing owed either
 * way: no block at all.
 */
export function OwedSection({ widget }: { widget: DashboardWidgetDto }) {
  const { data } = useQuery(owedQuery)
  const side = widget.settings.owedSide ?? 'both'
  const title = (
    <SectionTitle onOpen={() => openPage('/owed')}>{TITLE[side]}</SectionTitle>
  )
  if (!data)
    return (
      <View style={{ gap: 6 }}>
        {title}
        <Loading />
      </View>
    )
  const mine = side === 'i_owe' ? null : data.owedToMe
  const theirs = side === 'owed_to_me' ? null : data.iOwe
  const toMe = mine?.totalCents ?? 0
  const iOwe = theirs?.totalCents ?? 0
  if (toMe === 0 && iOwe === 0) return null
  const balance = toMe - iOwe
  return (
    <View style={{ gap: 6 }}>
      {title}
      <BigFigure
        size="card"
        tone={balance > 0 ? 'good' : 'plain'}
        value={
          side === 'both'
            ? formatSignedWholeEuros(balance)
            : formatWholeEuros(toMe + iOwe)
        }
      />
      <FlowBar
        inCents={toMe}
        outCents={iOwe}
        inLabel="On me doit"
        outLabel="Je dois"
      />
      <View style={{ gap: 11, marginTop: 8 }}>
        {owedPeople(mine?.contacts ?? [], theirs?.contacts ?? []).map(
          (person) => (
            <PersonRow key={person.contactId} person={person} />
          ),
        )}
      </View>
    </View>
  )
}

/**
 * What is left between us once both sides are counted, green when they owe
 * me, orange when I owe them; both sides under the name when both are open.
 * Only shown here: the refund nets both (#1230).
 */
function PersonRow({ person }: { person: OwedPerson }) {
  const theme = useTheme()
  const balance = person.toMe - person.iOwe
  const tone = balance >= 0 ? theme.good : theme.amber
  const both = person.toMe > 0 && person.iOwe > 0
  const figure =
    balance === 0 ? formatWholeEuros(0) : formatSignedWholeEuros(balance)
  return (
    <Card style={{ borderRadius: 30 }}>
      <Press
        sink={0.98}
        onPress={() => openPage(`/owed/${person.contactId}`)}
        accessibilityLabel={`${person.name}, ${figure}${both ? `, on me doit ${formatWholeEuros(person.toMe)}, je dois ${formatWholeEuros(person.iOwe)}` : ''}`}
        style={{
          minHeight: 64,
          gap: 13,
          paddingVertical: 10,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <PersonDisc name={person.name} />
        <View style={{ flex: 1, gap: 2 }}>
          <T weight={500} numberOfLines={1}>
            {person.name}
          </T>
          {both && (
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
            >
              <ArrowDownLeft size={14} color={theme.good} strokeWidth={2.5} />
              <T size={15.5} color={theme.muted} tabular>
                {formatWholeEuros(person.toMe)}
              </T>
              <View style={{ width: 6 }} />
              <ArrowUpRight size={14} color={theme.amber} strokeWidth={2.5} />
              <T size={15.5} color={theme.muted} tabular>
                {formatWholeEuros(person.iOwe)}
              </T>
            </View>
          )}
        </View>
        <T
          weight={700}
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
          color={balance === 0 ? theme.muted : tone}
          style={{ flexShrink: 0 }}
        >
          {figure}
        </T>
      </Press>
    </Card>
  )
}
