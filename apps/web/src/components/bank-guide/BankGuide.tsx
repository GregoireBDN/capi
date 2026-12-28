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
import { IconDisc, ItemRow, SearchField } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import {
  CheckIcon,
  ExternalLinkIcon,
  MonitorIcon,
  SmartphoneIcon,
} from 'lucide-react'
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
  'flex h-[30px] items-center gap-[6px] rounded-full px-[11px] text-[13px] font-semibold [&_svg]:size-[14px]'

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
  const Icon = PLACE_ICON[path.place]
  const tested = !guideToConfirm(path)
  const chosen = (
    <>
      <Icon aria-hidden />
      {guidePlaceWord(path.place)}
    </>
  )
  return (
    <p className="flex flex-wrap items-center gap-2">
      {onChange ? (
        <button
          type="button"
          onClick={onChange}
          aria-label={`${guidePlaceWord(path.place)}, changer`}
          className={cn(PILL, 'bg-primary/12 text-primary touch-hitbox')}
        >
          {chosen}
        </button>
      ) : (
        <span className={cn(PILL, 'bg-primary/12 text-primary')}>{chosen}</span>
      )}
      <span
        className={cn(
          PILL,
          tested
            ? 'bg-success/15 text-success-foreground dark:text-success'
            : 'bg-muted text-muted-foreground font-medium',
        )}
      >
        {tested && <CheckIcon aria-hidden />}
        {guideCheckWords(path)}
      </span>
      {path.place === 'site' && (
        <a
          href={guide.site.url}
          target="_blank"
          rel="noreferrer noopener"
          aria-label={`Ouvrir ${guide.site.name}`}
          className="text-primary touch-hitbox ml-auto flex items-center gap-[5px] text-[13px] font-semibold [&_svg]:size-[14px]"
        >
          Ouvrir
          <ExternalLinkIcon aria-hidden />
        </a>
      )}
    </p>
  )
}

/**
 * One screen of the guide: where the export is, the drawing, the few words
 * and the dots. Every screen is as tall as the others.
 */
export function BankGuideStep({
  at,
  onChangePlace,
}: {
  at: GuideAt
  onChangePlace: () => void
}) {
  const { choice, step } = at
  const guide = choice === 'other' ? null : choice
  const path = guide && guidePath(guide, at.place)
  const bank = path?.steps.at(step)
  const length = choiceLength(choice, at.place)
  return (
    <div className="space-y-3">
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
