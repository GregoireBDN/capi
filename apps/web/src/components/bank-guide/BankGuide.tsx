import {
  BANK_GUIDES,
  GUIDE_SEARCH_FROM,
  guideLength,
  guidePlaceWords,
  guideToConfirm,
  searchBankGuides,
} from '@capi/shared/bank-guides'
import type { BankGuide } from '@capi/shared/bank-guides'
import { IconDisc, ItemRow, SearchField } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useState } from 'react'
import { BankScreen, CapiScreen } from './GuideDrawing'

/** A bank chosen in « Ta banque ? », or one Capi has no guide for yet. */
export type GuideChoice = BankGuide | 'other'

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
              subtitle={guidePlaceWords(guide.place)}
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

/** How many screens a choice has, Capi's own included. */
export function choiceLength(choice: GuideChoice): number {
  return choice === 'other' ? 1 : guideLength(choice)
}

const PILL =
  'flex h-[26px] items-center rounded-full px-[10px] text-[13px] font-semibold'

/**
 * One screen of the guide: where the export is, the drawing, the few words
 * and the dots. Every screen is as tall as the others.
 */
export function BankGuideStep({
  choice,
  step,
}: {
  choice: GuideChoice
  /** From 0; the last one is Capi's own. */
  step: number
}) {
  const guide = choice === 'other' ? null : choice
  const bank = guide?.steps.at(step)
  const length = choiceLength(choice)
  return (
    <div className="space-y-3">
      {guide && (
        <p className="flex flex-wrap items-center gap-2">
          <span className={cn(PILL, 'bg-muted text-muted-foreground')}>
            {guidePlaceWords(guide.place)}
          </span>
          {guideToConfirm(guide) && (
            <span
              className={cn(
                PILL,
                'bg-warning/20 text-warning-foreground dark:text-warning',
              )}
            >
              À confirmer
            </span>
          )}
          <a
            href={guide.source.url}
            target="_blank"
            rel="noreferrer noopener"
            className="text-muted-foreground touch-hitbox ml-auto text-[13px] underline underline-offset-2"
          >
            {guide.source.site}
          </a>
        </p>
      )}
      {guide && bank ? (
        <BankScreen guide={guide} step={bank} />
      ) : (
        <CapiScreen />
      )}
      <p
        aria-live="polite"
        className="flex min-h-[3.2em] items-center justify-center text-center leading-snug text-balance"
      >
        <span>
          <StepWords choice={choice} step={step} />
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

function StepWords({ choice, step }: { choice: GuideChoice; step: number }) {
  if (choice === 'other') {
    return (
      <>
        Sur le site de ta banque, cherche <Quoted>Télécharger</Quoted> ou{' '}
        <Quoted>Exporter</Quoted>, en CSV.
      </>
    )
  }
  const bank = choice.steps.at(step)
  if (!bank) return <>Reviens dans Capi et dépose le fichier.</>
  return (
    <>
      {bank.say} {bank.quote && <Quoted>{bank.quote}</Quoted>}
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
