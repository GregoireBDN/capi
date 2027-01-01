import {
  BANK_GUIDES,
  GUIDE_SEARCH_FROM,
  guideHasHint,
  guideInk,
  guidePath,
  guidePlaceWords,
  searchBankGuides,
} from '@capi/shared/bank-guides'
import type { BankGuide, GuideStep } from '@capi/shared/bank-guides'
import { bankLogo } from '@capi/shared/bank-logos'
import { ExternalLink, Search } from 'lucide-react-native'
import { useState } from 'react'
import { Linking, Platform, View } from 'react-native'
import { BankTile } from '#/bank/BankTile'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { BankScreen } from './Drawing'
import { DropZone } from './DropZone'
import { choiceLength } from './use-guide'
import type { GuideAt, GuideChoice } from './use-guide'

/**
 * The bank's logo, one of those Capi carries itself (the owner, 2026-12-29),
 * else its colour and initials. Never inside a drawing.
 */
export function GuideMark({ guide }: { guide: BankGuide }) {
  if (bankLogo(guide.name)) return <BankTile name={guide.name} />
  return <Disc color={guide.color} letters={guide.initials} solid />
}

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
            leading={<GuideMark guide={guide} />}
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

/**
 * « Ouvrir », at the right of the panel's title, or under the card on
 * the welcome's blue screen (`onBlue`; the owner, 2026-12-29): the
 * bank's site on the site's path, or, on an iPhone, the app's page on the
 * App Store (its own button opens the app). Nothing where there is nothing
 * to open.
 */
export function GuideOpen({
  at,
  onBlue = false,
}: {
  at: GuideAt | null
  /** Straight on the blue: across the screen, in the bank's colour. */
  onBlue?: boolean
}) {
  const theme = useTheme()
  if (!at || at.choice === 'other') return null
  const guide = at.choice
  const site = guidePath(guide, at.place).place === 'site'
  const store = Platform.OS === 'ios' ? guide.appStore : undefined
  const url = site ? guide.site.url : store
  if (!url) return null
  const color = onBlue ? guideInk(guide.color) : theme.primary
  return (
    <Press
      accessibilityRole="link"
      accessibilityLabel={
        site ? `Ouvrir ${guide.site.name}` : `Ouvrir l’appli ${guide.name}`
      }
      onPress={() => void Linking.openURL(url)}
      style={{
        gap: 6,
        height: onBlue ? 54 : 44,
        borderRadius: 27,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: onBlue ? guide.color : theme.card,
      }}
    >
      <T size={onBlue ? 17 : 15} weight={600} color={color}>
        Ouvrir
      </T>
      <ExternalLink size={15} color={color} />
    </Press>
  )
}

/**
 * One screen of the guide: where the export is, the drawing, the few words
 * and the dots. Every screen is as tall as the others.
 */
export function GuideStepView({
  at,
  onFile,
}: {
  at: GuideAt
  /** The last screen touched: the phone's file picker. */
  onFile: () => void
}) {
  const theme = useTheme()
  const { choice, step } = at
  const guide = choice === 'other' ? null : choice
  const path = guide && guidePath(guide, at.place)
  const bank = path?.steps.at(step)
  const length = choiceLength(choice, at.place)
  const [say, quote] = stepWords(choice === 'other', bank)
  return (
    <View style={{ gap: 12 }}>
      {guide && bank ? (
        <BankScreen guide={guide} step={bank} app={path?.place === 'app'} />
      ) : (
        <DropZone pdf={path?.file === 'pdf'} onOpen={onFile} />
      )}
      <View
        style={{
          minHeight: guideHasHint(path) ? 76 : 52,
          gap: 4,
          justifyContent: 'center',
        }}
      >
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
        {bank?.hint && (
          <T size={15} color={theme.muted} style={{ textAlign: 'center' }}>
            {bank.hint}
          </T>
        )}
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
