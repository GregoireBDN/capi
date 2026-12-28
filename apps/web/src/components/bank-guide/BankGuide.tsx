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
import { IconDisc, ItemRow, SearchField } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { MonitorIcon, SmartphoneIcon } from 'lucide-react'
import { useState } from 'react'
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
                <IconDisc color={guide.color} tone="tint" size="lg">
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

const PILL =
  'flex h-[26px] items-center rounded-full px-[10px] text-[13px] font-semibold'

/**
 * Above the drawing: where the path is followed, whether someone tried it,
 * and the page it was read on.
 */
function PathLine({ path }: { path: GuidePath }) {
  return (
    <p className="flex flex-wrap items-center gap-2">
      <span className={cn(PILL, 'bg-muted text-muted-foreground')}>
        {guidePlaceWord(path.place)}
      </span>
      {guideToConfirm(path) && (
        <span
          className={cn(
            PILL,
            'bg-warning/20 text-warning-foreground dark:text-warning',
          )}
        >
          À confirmer
        </span>
      )}
      {'url' in path.source && (
        <a
          href={path.source.url}
          target="_blank"
          rel="noreferrer noopener"
          className="text-muted-foreground touch-hitbox ml-auto text-[13px] underline underline-offset-2"
        >
          {path.source.site}
        </a>
      )}
    </p>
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
      {path && <PathLine path={path} />}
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
