import {
  BANK_GUIDES,
  GUIDE_SEARCH_FROM,
  GUIDE_PLACES,
  guideDetour,
  guideInk,
  guidePath,
  guidePlaceWord,
  guidePlaceWords,
  searchBankGuides,
} from '@capi/shared/bank-guides'
import type { BankGuide, GuidePlace, GuideStep } from '@capi/shared/bank-guides'
import { bankLogo } from '@capi/shared/bank-logos'
import { IconDisc, ItemRow, SearchField } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { ExternalLinkIcon, MonitorIcon, SmartphoneIcon } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { BankTile } from '#/components/bank-connections'
import { BankScreen, CapiScreen } from './GuideDrawing'
import { choiceLength } from './useBankGuide'
import type { GuideAt, GuideChoice } from './useBankGuide'

/**
 * The bank's logo, one of those Capi carries itself (the owner, 2026-12-29),
 * else its colour and initials. Never inside a drawing.
 */
export function BankGuideMark({ guide }: { guide: BankGuide }) {
  if (bankLogo(guide.name)) return <BankTile name={guide.name} />
  return (
    <IconDisc color={guide.color} size="lg">
      <span className="cap-trim">{guide.initials}</span>
    </IconDisc>
  )
}

/** « Ta banque ? »: the banks that have a guide, then any other. */
export function BankGuideList({
  onPick,
}: {
  onPick: (choice: GuideChoice) => void
}) {
  const [query, setQuery] = useState('')
  const found = searchBankGuides(query)
  return (
    <>
      {BANK_GUIDES.length >= GUIDE_SEARCH_FROM && (
        <SearchField
          aria-label="Rechercher une banque"
          placeholder="Rechercher"
          autoComplete="off"
          value={query}
          onValueChange={setQuery}
        />
      )}
      <ul className="card-surface rounded-card p-2">
        {found.map((guide) => (
          <li key={guide.id}>
            <ItemRow
              leading={<BankGuideMark guide={guide} />}
              title={guide.name}
              subtitle={guidePlaceWords(guide)}
              onClick={() => onPick(guide)}
            />
          </li>
        ))}
        <li>
          <ItemRow
            leading={<IconDisc size="lg">?</IconDisc>}
            title="Autre banque"
            onClick={() => onPick('other')}
          />
        </li>
      </ul>
    </>
  )
}

const PLACE_ICON: Record<GuidePlace, typeof MonitorIcon> = {
  site: MonitorIcon,
  app: SmartphoneIcon,
}

/**
 * « Où ? »: its site or its app, asked first for every bank; the steps that
 * follow are that place's alone. A place without steps says which one it
 * goes through.
 */
export function BankGuidePlaces({
  guide,
  onPick,
}: {
  guide: BankGuide
  onPick: (place: GuidePlace) => void
}) {
  return (
    <ul className="card-surface rounded-card p-2">
      {GUIDE_PLACES.map((place) => {
        const Icon = PLACE_ICON[place]
        return (
          <li key={place}>
            <ItemRow
              leading={
                <IconDisc color={guide.color} tone="solid" size="lg">
                  <Icon aria-hidden />
                </IconDisc>
              }
              title={guidePlaceWord(place)}
              subtitle={guideDetour(guide, place)}
              onClick={() => onPick(place)}
            />
          </li>
        )
      })}
    </ul>
  )
}

const noChange = () => () => {}

/** Whether the page is read on an iPhone or an iPad (never on the server). */
function useOnIphone(): boolean {
  return useSyncExternalStore(
    noChange,
    () => /iPhone|iPad|iPod/.test(navigator.userAgent),
    () => false,
  )
}

/**
 * « Ouvrir », at the right of the panel's title, or under the card on
 * the welcome's blue screen (`onBlue`; the owner, 2026-12-29): the
 * bank's site on the site's path, or, on an iPhone, the app's page on the
 * App Store (its own button opens the app). A plain link opened apart;
 * nothing where there is nothing to open.
 */
export function BankGuideOpen({
  at,
  onBlue = false,
}: {
  at: GuideAt | null
  /** Straight on the blue: across the screen, in the bank's colour. */
  onBlue?: boolean
}) {
  const onIphone = useOnIphone()
  if (!at || at.choice === 'other') return null
  const guide = at.choice
  const site = guidePath(guide, at.place).place === 'site'
  const href = site ? guide.site.url : onIphone ? guide.appStore : undefined
  if (!href) return null
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      aria-label={
        site ? `Ouvrir ${guide.site.name}` : `Ouvrir l’appli ${guide.name}`
      }
      style={
        onBlue
          ? { backgroundColor: guide.color, color: guideInk(guide.color) }
          : undefined
      }
      className={cn(
        'flex shrink-0 items-center font-semibold',
        onBlue
          ? 'h-[52px] w-full justify-center gap-[8px] rounded-[18px] text-[17px] [&_svg]:size-[17px]'
          : 'card-surface text-primary touch-hitbox h-[36px] w-fit gap-[6px] rounded-full px-[14px] text-[14px] [&_svg]:size-[15px]',
      )}
    >
      Ouvrir
      <ExternalLinkIcon aria-hidden />
    </a>
  )
}

/**
 * One screen of the guide: where the export is, the drawing, the few words
 * and the dots. Every screen is as tall as the others.
 */
export function BankGuideStep({ at }: { at: GuideAt }) {
  const { choice, step } = at
  const guide = choice === 'other' ? null : choice
  const path = guide && guidePath(guide, at.place)
  const bank = path?.steps.at(step)
  const length = choiceLength(choice, at.place)
  return (
    <div className="space-y-3">
      {guide && bank ? (
        <BankScreen guide={guide} step={bank} app={path?.place === 'app'} />
      ) : (
        <CapiScreen pdf={path?.file === 'pdf'} />
      )}
      <p
        aria-live="polite"
        className="flex min-h-[3.2em] items-center justify-center text-center leading-snug text-balance"
      >
        <span>
          <StepWords words={bank} other={choice === 'other'} />
        </span>
      </p>
      {length > 1 && (
        <ol
          aria-label={`Écran ${step + 1} sur ${length}`}
          className="flex justify-center gap-1.5"
        >
          {Array.from({ length }, (_, dot) => (
            <li
              key={dot}
              aria-hidden
              className={cn(
                'h-1.5 rounded-full transition-[width,background-color] duration-300 motion-reduce:transition-none',
                dot === step ? 'bg-primary w-5' : 'track-surface w-1.5',
              )}
            />
          ))}
        </ol>
      )}
    </div>
  )
}

function StepWords({ words, other }: { words?: GuideStep; other: boolean }) {
  if (other) {
    return (
      <>
        Sur le site de ta banque, cherche <Quoted>Télécharger</Quoted> ou{' '}
        <Quoted>Exporter</Quoted>, en CSV.
      </>
    )
  }
  if (!words) return <>Reviens dans Capi et dépose le fichier.</>
  return (
    <>
      {words.say} {words.quote && <Quoted>{words.quote}</Quoted>}
    </>
  )
}

/** The bank's own name for a button, as written on its screen. */
function Quoted({ children }: { children: string }) {
  // Unbreakable spaces: a « » never ends up alone on a line.
  return (
    <strong className="font-semibold">
      «{'\u00a0'}
      {children}
      {'\u00a0'}»
    </strong>
  )
}
