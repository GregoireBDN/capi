import {
  BANK_GUIDES,
  GUIDE_SEARCH_FROM,
  guideCheckWords,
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
import {
  Check,
  ExternalLink,
  Monitor,
  Search,
  Smartphone,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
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
  icon: Icon,
  bold = true,
}: {
  label: string
  ink: string
  fill: string
  icon?: LucideIcon
  bold?: boolean
}) {
  return (
    <View
      style={{
        height: 30,
        gap: 6,
        borderRadius: 15,
        paddingHorizontal: 11,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: fill,
      }}
    >
      {Icon && <Icon size={14} color={ink} />}
      <T
        size={13}
        weight={bold ? 600 : 500}
        color={ink}
        allowFontScaling={false}
      >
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
 * Above the drawing: the place chosen, as a choice made (its icon, Capi's
 * blue; pressing it goes back to the choice when the bank has two), then
 * whether someone tried the path, and on the site's path a link that opens
 * the bank's site.
 */
function PathLine({
  guide,
  path,
  onChange,
}: {
  guide: BankGuide
  path: GuidePath
  /** Back to « Sur le site » or « Dans l'appli », when the bank has both. */
  onChange?: () => void
}) {
  const theme = useTheme()
  const tested = !guideToConfirm(path)
  const words = guidePlaceWord(path.place)
  const chosen = (
    <Pill
      icon={PLACE_ICON[path.place]}
      label={words}
      ink={theme.primary}
      fill={mix(theme.primary, theme.card, 0.12)}
    />
  )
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
      {onChange ? (
        <Press
          accessibilityLabel={`${words}, changer`}
          onPress={() => {
            haptic.key()
            onChange()
          }}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          {chosen}
        </Press>
      ) : (
        chosen
      )}
      <Pill
        icon={tested ? Check : undefined}
        label={guideCheckWords(path)}
        ink={tested ? theme.income : theme.muted}
        fill={tested ? mix(theme.income, theme.card, 0.15) : theme.control}
        bold={tested}
      />
      {path.place === 'site' && (
        <Press
          accessibilityRole="link"
          accessibilityLabel={`Ouvrir ${guide.site.name}`}
          onPress={() => void Linking.openURL(guide.site.url)}
          style={{
            gap: 5,
            marginLeft: 'auto',
            minHeight: 44,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <T size={13} weight={600} color={theme.primary}>
            Ouvrir
          </T>
          <ExternalLink size={14} color={theme.primary} />
        </Press>
      )}
    </View>
  )
}

/**
 * One screen of the guide: where the export is, the drawing, the few words
 * and the dots. Every screen is as tall as the others.
 */
export function GuideStepView({
  at,
  onChangePlace,
}: {
  at: GuideAt
  onChangePlace: () => void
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
      {guide && path && (
        <PathLine
          guide={guide}
          path={path}
          onChange={guidePlaces(guide).length > 1 ? onChangePlace : undefined}
        />
      )}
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
