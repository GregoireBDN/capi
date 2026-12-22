import { cn, IconDisc, SegmentedControl, SegmentedControlItem } from '@capi/ui'
import {
  ArrowDownLeftIcon,
  CalendarDaysIcon,
  PlusIcon,
  TagIcon,
  XIcon,
} from 'lucide-react'
import { useState } from 'react'
import { WordChips } from './ContactFields'

// MOCKUP ONLY (#1245, round 2): three ways to show the bank words and the
// day, chosen by the owner, then this file goes.

export type MockRound2 = '1' | '2' | '3'
export function mockRound2(): MockRound2 | null {
  if (typeof localStorage === 'undefined') return null
  const v = localStorage.getItem('capi.contact-mock')
  return v === '1' || v === '2' || v === '3' ? v : null
}

const GREEN = 'var(--chart-income)'

type Props = {
  variant: MockRound2
  words: string[]
  setWords: (words: string[]) => void
  pending: string
  setPending: (text: string) => void
  day: number | null
  setDay: (day: number | null) => void
}

export function MockBody(props: Props) {
  if (props.variant === '1') return <WordRows {...props} />
  if (props.variant === '2') return <FromTransfers {...props} />
  return <InlineAndMoment {...props} />
}

/** 1 · Liste: one white row per word, « + Ajouter » last; no day. */
function WordRows({ words, setWords, pending, setPending }: Props) {
  const [adding, setAdding] = useState(false)
  return (
    <div className="card-surface rounded-card py-1">
      {words.map((word) => (
        <div key={word} className="flex min-h-12 items-center gap-3 px-3">
          <IconDisc color={GREEN} tone="tint" size="sm">
            <ArrowDownLeftIcon />
          </IconDisc>
          <span className="min-w-0 flex-1 truncate font-medium">{word}</span>
          <button
            type="button"
            aria-label={`Retirer ${word}`}
            className="text-muted-foreground touch-hitbox grid size-7 place-items-center rounded-full"
            onClick={() => setWords(words.filter((w) => w !== word))}
          >
            <XIcon className="size-4" aria-hidden />
          </button>
        </div>
      ))}
      {adding ? (
        <div className="flex min-h-12 items-center gap-3 px-3">
          <IconDisc color={GREEN} tone="tint" size="sm">
            <ArrowDownLeftIcon />
          </IconDisc>
          <input
            autoFocus
            value={pending}
            placeholder="Mot du virement"
            onChange={(e) => setPending(e.target.value.toUpperCase())}
            onBlur={() => setAdding(false)}
            className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-base outline-none"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="text-primary flex min-h-12 w-full items-center gap-3 px-3 font-medium"
        >
          <IconDisc color="var(--primary)" tone="tint" size="sm">
            <PlusIcon />
          </IconDisc>
          Ajouter un mot
        </button>
      )}
    </div>
  )
}

/** Synthetic labels of the contact's last repayments (mockup only). */
const LABELS = [
  ['VIR', 'SEPA', 'CAMILLE', 'MARTIN', 'COURSES'],
  ['VIR', 'INST', 'CAMILLE', 'MARTIN'],
  ['VIR', 'C.', 'MARTIN', 'LOYER', 'DEC'],
]

/** 2 · Ses virements: her last transfers, a tap picks a word; no day. */
function FromTransfers({ words, setWords }: Props) {
  const toggle = (word: string) =>
    setWords(
      words.includes(word) ? words.filter((w) => w !== word) : [...words, word],
    )
  return (
    <div className="space-y-2">
      {LABELS.map((label, i) => (
        <div
          key={i}
          className="card-surface rounded-card flex items-start gap-3 p-3"
        >
          <IconDisc color={GREEN} tone="tint" size="sm" className="mt-1">
            <ArrowDownLeftIcon />
          </IconDisc>
          <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
            {label.map((word, j) => {
              const on = words.some((w) => w.split(' ').includes(word))
              return (
                <button
                  key={j}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(word)}
                  className={cn(
                    'h-8 rounded-lg px-2 font-mono text-sm tracking-tight',
                    on ? 'key-primary' : 'text-muted-foreground bg-glass-fill',
                  )}
                >
                  {word}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

/** 3 · Champ + moment: chips inside one field; Début · Milieu · Fin. */
function InlineAndMoment({
  words,
  setWords,
  pending,
  setPending,
  day,
  setDay,
}: Props) {
  const moment = day === null ? 'end' : day <= 10 ? 'start' : 'mid'
  return (
    <>
      <div className="field-filled rounded-control flex items-start gap-2 p-2 pl-3">
        <TagIcon
          className="text-muted-foreground mt-2.5 size-4 shrink-0"
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <WordChips
            id="contact-words"
            labelledBy="contact-words"
            words={words}
            onChange={setWords}
            pending={pending}
            onPendingChange={setPending}
          />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <CalendarDaysIcon
          className="text-muted-foreground size-4 shrink-0"
          aria-hidden
        />
        <div className="flex-1">
          <SegmentedControl
            fullWidth
            aria-label="Quand"
            value={moment}
            onValueChange={(v) =>
              setDay(v === 'start' ? 5 : v === 'mid' ? 15 : null)
            }
          >
            <SegmentedControlItem value="start">Début</SegmentedControlItem>
            <SegmentedControlItem value="mid">Milieu</SegmentedControlItem>
            <SegmentedControlItem value="end">Fin</SegmentedControlItem>
          </SegmentedControl>
        </div>
      </div>
    </>
  )
}
