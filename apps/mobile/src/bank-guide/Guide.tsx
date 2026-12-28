import {
  BANK_GUIDES,
  GUIDE_SEARCH_FROM,
  guidePath,
  guidePlaceWord,
  guidePlaceWords,
  guidePlaces,
  guideToConfirm,
  searchBankGuides,
} from '@capi/shared/bank-guides'
import type {
  BankGuide,
  GuidePath,
  GuidePlace,
  GuideStep,
} from '@capi/shared/bank-guides'
import { Monitor, Search, Smartphone } from 'lucide-react-native'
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
import { choiceLength } from './use-guide'
import type { GuideAt, GuideChoice } from './use-guide'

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
            subtitle={guidePlaceWords(guide)}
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
function stepWords(other: boolean, words?: GuideStep): [string, string?] {
  if (other)
    return [
      'Sur le site de ta banque, cherche « Télécharger » ou « Exporter », en CSV.',
    ]
  if (!words) return ['Reviens dans Capi et dépose le fichier.']
  return [words.say, words.quote]
}

const PLACE_ICON = { site: Monitor, app: Smartphone } as const

/**
 * « Où ? »: a bank that exports from its site and from its app asks which
 * one first; the steps that follow are that place's alone.
 */
export function GuidePlaces({
  guide,
  onPick,
}: {
  guide: BankGuide
  onPick: (place: GuidePlace) => void
}) {
  return (
    <Card>
      {guidePlaces(guide).map((place) => (
        <Row
          key={place}
          leading={<Disc color={guide.color} icon={PLACE_ICON[place]} />}
          title={guidePlaceWord(place)}
          onPress={() => {
            haptic.choice()
            onPick(place)
          }}
        />
      ))}
    </Card>
  )
}

/**
 * Above the drawing: where the path is followed, whether someone tried it,
 * and the page it was read on.
 */
function PathLine({ path }: { path: GuidePath }) {
  const theme = useTheme()
  const { source } = path
  return (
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
        label={guidePlaceWord(path.place)}
        ink={theme.muted}
        fill={theme.control}
      />
      {guideToConfirm(path) && (
        <Pill
          label="À confirmer"
          ink={theme.amber}
          fill={mix(theme.amber, theme.card, 0.16)}
        />
      )}
      {'url' in source && (
        <Press
          accessibilityRole="link"
          accessibilityLabel={`Source : ${source.site}`}
          onPress={() => void Linking.openURL(source.url)}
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
            {source.site}
          </T>
        </Press>
      )}
    </View>
  )
}

/**
 * One screen of the guide: where the export is, the drawing, the few words
 * and the dots. Every screen is as tall as the others.
 */
export function GuideStepView({ at }: { at: GuideAt }) {
  const theme = useTheme()
  const { choice, step } = at
  const guide = choice === 'other' ? null : choice
  const path = guide && guidePath(guide, at.place)
  const bank = path?.steps.at(step)
  const length = choiceLength(choice, at.place)
  const [say, quote] = stepWords(choice === 'other', bank)
  return (
    <View style={{ gap: 12 }}>
      {path && <PathLine path={path} />}
      {guide && bank ? (
        <BankScreen guide={guide} step={bank} app={path?.place === 'app'} />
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
