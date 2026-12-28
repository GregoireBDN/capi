import {
  BANK_GUIDES,
  GUIDE_SEARCH_FROM,
  guidePath,
  guidePlaceWord,
  guidePlaceWords,
  guidePlaces,
  searchBankGuides,
} from '@capi/shared/bank-guides'
import type {
  BankGuide,
  GuidePath,
  GuidePlace,
  GuideStep,
} from '@capi/shared/bank-guides'
import { ExternalLink, Monitor, Search, Smartphone } from 'lucide-react-native'
import { useState } from 'react'
import { Linking, Platform, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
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

/** The few words of a screen, the bank's own name for the button quoted. */
function stepWords(other: boolean, words?: GuideStep): [string, string?] {
  if (other)
    return [
      'Sur le site de ta banque, cherche « Télécharger » ou « Exporter », en CSV.',
    ]
  if (!words) return ['Reviens dans Capi et dépose le fichier.']
  return [words.say, words.quote]
}

/** A plain link opened apart: the bank's site, or its app's store page. */
function OpenLink({
  label,
  name,
  url,
}: {
  label: string
  name: string
  url: string
}) {
  const theme = useTheme()
  return (
    <Press
      accessibilityRole="link"
      accessibilityLabel={name}
      onPress={() => void Linking.openURL(url)}
      style={{
        gap: 6,
        height: 44,
        borderRadius: 22,
        paddingHorizontal: 16,
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.card,
      }}
    >
      <T size={13} weight={600} color={theme.primary}>
        {label}
      </T>
      <ExternalLink size={14} color={theme.primary} />
    </Press>
  )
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
          leading={<Disc color={guide.color} icon={PLACE_ICON[place]} solid />}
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
 * Above the drawing: a key that opens the bank's site on the site's path,
 * or, on an iPhone, the app's page on the App Store (its own button opens
 * the app). Nothing where there is nothing to open. The place chosen is
 * said under the bank's name, by the panel (the owner, 2026-12-28).
 */
function OpenKey({ guide, path }: { guide: BankGuide; path: GuidePath }) {
  if (path.place === 'site')
    return (
      <OpenLink
        label="Ouvrir le site"
        name={`Ouvrir ${guide.site.name}`}
        url={guide.site.url}
      />
    )
  if (Platform.OS === 'ios' && guide.appStore)
    return (
      <OpenLink
        label="Ouvrir l’appli"
        name={`Ouvrir l’appli ${guide.name}`}
        url={guide.appStore}
      />
    )
  return null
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
      {guide && path && <OpenKey guide={guide} path={path} />}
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
