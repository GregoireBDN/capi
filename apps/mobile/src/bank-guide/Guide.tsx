import {
  BANK_GUIDES,
  GUIDE_SEARCH_FROM,
  guideLength,
  guidePlaceWords,
  guideToConfirm,
  searchBankGuides,
} from '@capi/shared/bank-guides'
import type { BankGuide } from '@capi/shared/bank-guides'
import { Search } from 'lucide-react-native'
import { useState } from 'react'
import { Linking, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { BankScreen, CapiScreen } from './Drawing'

/** A bank chosen in « Ta banque ? », or one Capi has no guide for yet. */
export type GuideChoice = BankGuide | 'other'

/** How many screens a choice has, Capi's own included. */
export function choiceLength(choice: GuideChoice): number {
  return choice === 'other' ? 1 : guideLength(choice)
}

/** What a choice is called, at the top of its screens. */
export const choiceName = (choice: GuideChoice) =>
  choice === 'other' ? 'Autre banque' : choice.name

/** « Ta banque ? »: the banks that have a guide, then any other. */
export function GuideList({
  onPick,
}: {
  onPick: (choice: GuideChoice) => void
}) {
  const [query, setQuery] = useState('')
  const pick = (choice: GuideChoice) => {
    haptic.choice()
    onPick(choice)
  }
  return (
    <>
      {BANK_GUIDES.length >= GUIDE_SEARCH_FROM && (
        <TextField
          icon={Search}
          label="Rechercher une banque"
          value={query}
          onChange={setQuery}
          autoCorrect={false}
        />
      )}
      <Card>
        {searchBankGuides(query).map((guide) => (
          <Row
            key={guide.id}
            // Its colour and initials: a guide carries no logo.
            leading={
              <Disc color={guide.color} letters={guide.initials} solid />
            }
            title={guide.name}
            subtitle={guidePlaceWords(guide.place)}
            onPress={() => pick(guide)}
          />
        ))}
        <Row
          leading={<Disc color={null} letters="?" />}
          title="Autre banque"
          onPress={() => pick('other')}
        />
      </Card>
    </>
  )
}

function Pill({
  label,
  ink,
  fill,
}: {
  label: string
  ink: string
  fill: string
}) {
  return (
    <View
      style={{
        height: 26,
        borderRadius: 13,
        paddingHorizontal: 10,
        justifyContent: 'center',
        backgroundColor: fill,
      }}
    >
      <T size={13} weight={600} color={ink} allowFontScaling={false}>
        {label}
      </T>
    </View>
  )
}

/** The few words of a screen, the bank's own name for the button quoted. */
function stepWords(choice: GuideChoice, step: number): [string, string?] {
  if (choice === 'other')
    return [
      'Sur le site de ta banque, cherche « Télécharger » ou « Exporter », en CSV.',
    ]
  const bank = choice.steps.at(step)
  if (!bank) return ['Reviens dans Capi et dépose le fichier.']
  return [bank.say, bank.quote]
}

/**
 * One screen of the guide: where the export is, the drawing, the few words
 * and the dots. Every screen is as tall as the others.
 */
export function GuideStepView({
  choice,
  step,
}: {
  choice: GuideChoice
  /** From 0; the last one is Capi's own. */
  step: number
}) {
  const theme = useTheme()
  const guide = choice === 'other' ? null : choice
  const bank = guide?.steps.at(step)
  const length = choiceLength(choice)
  const [say, quote] = stepWords(choice, step)
  return (
    <View style={{ gap: 12 }}>
      {guide && (
        <View
          style={{
            gap: 8,
            minHeight: 44,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <Pill
            label={guidePlaceWords(guide.place)}
            ink={theme.muted}
            fill={theme.control}
          />
          {guideToConfirm(guide) && (
            <Pill
              label="À confirmer"
              ink={theme.amber}
              fill={mix(theme.amber, theme.card, 0.16)}
            />
          )}
          <Press
            accessibilityRole="link"
            accessibilityLabel={`Source : ${guide.source.site}`}
            onPress={() => void Linking.openURL(guide.source.url)}
            style={{
              marginLeft: 'auto',
              minHeight: 44,
              justifyContent: 'center',
            }}
          >
            <T
              size={13}
              color={theme.muted}
              style={{ textDecorationLine: 'underline' }}
            >
              {guide.source.site}
            </T>
          </Press>
        </View>
      )}
      {guide && bank ? (
        <BankScreen guide={guide} step={bank} />
      ) : (
        <CapiScreen />
      )}
      <View style={{ minHeight: 52, justifyContent: 'center' }}>
        <T
          size={18}
          accessibilityLiveRegion="polite"
          style={{ textAlign: 'center', lineHeight: 24 }}
        >
          {say}
          {quote && (
            <T size={18} weight={600}>
              {` «\u00a0${quote}\u00a0»`}
            </T>
          )}
        </T>
      </View>
      {length > 1 && (
        <View
          accessible
          accessibilityLabel={`Écran ${step + 1} sur ${length}`}
          style={{ gap: 6, flexDirection: 'row', justifyContent: 'center' }}
        >
          {Array.from({ length }, (_, dot) => (
            <View
              key={dot}
              style={{
                height: 6,
                borderRadius: 3,
                width: dot === step ? 20 : 6,
                backgroundColor: dot === step ? theme.primary : theme.track,
              }}
            />
          ))}
        </View>
      )}
    </View>
  )
}
