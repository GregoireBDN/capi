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
import { IconDisc, ItemRow, SearchField } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { ExternalLinkIcon, MonitorIcon, SmartphoneIcon } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { BankScreen, CapiScreen } from './GuideDrawing'
import { choiceLength } from './useBankGuide'
import type { GuideAt, GuideChoice } from './useBankGuide'

/** The bank's disc: its colour and initials, never its logo. */
function BankDisc({ guide }: { guide: BankGuide }) {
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
              leading={<BankDisc guide={guide} />}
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
 * « Où ? »: a bank that exports from its site and from its app asks which
 * one first; the steps that follow are that place's alone.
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
      {guidePlaces(guide).map((place) => {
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
              onClick={() => onPick(place)}
            />
          </li>
        )
      })}
    </ul>
  )
}

/** A plain link opened apart: the bank's site, or its app's store page. */
function OpenLink({
  href,
  name,
  children,
}: {
  href: string
  name: string
  children: string
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      aria-label={name}
      className="card-surface text-primary touch-hitbox flex h-[34px] w-fit items-center gap-[6px] rounded-full px-[14px] text-[14px] font-semibold [&_svg]:size-[15px]"
    >
      {children}
      <ExternalLinkIcon aria-hidden />
    </a>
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
 * Above the drawing: a key that opens the bank's site on the site's path,
 * or, on an iPhone, the app's page on the App Store (its own button opens
 * the app). Nothing where there is nothing to open. The place chosen is
 * said under the bank's name, by the panel (the owner, 2026-12-28).
 */
function OpenKey({ guide, path }: { guide: BankGuide; path: GuidePath }) {
  const onIphone = useOnIphone()
  if (path.place === 'site')
    return (
      <OpenLink href={guide.site.url} name={`Ouvrir ${guide.site.name}`}>
        Ouvrir le site
      </OpenLink>
    )
  if (onIphone && guide.appStore)
    return (
      <OpenLink href={guide.appStore} name={`Ouvrir l’appli ${guide.name}`}>
        Ouvrir l’appli
      </OpenLink>
    )
  return null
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
      {guide && path && <OpenKey guide={guide} path={path} />}
      {guide && bank ? (
        <BankScreen guide={guide} step={bank} app={path?.place === 'app'} />
      ) : (
        <CapiScreen />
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
