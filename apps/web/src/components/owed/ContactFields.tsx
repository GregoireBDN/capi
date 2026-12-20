import { cn } from '@capi/ui'
import { XIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { CHIP_CLASS } from '#/components/shared'

/**
 * The words of a contact's bank labels as chips (#1245): each word a chip
 * with its ✕, a field at the end adds one (Entrée or a comma). No sentence:
 * what they are for is the row's icon and label.
 */
export function WordChips({
  id,
  labelledBy,
  words,
  onChange,
  pending,
  onPendingChange,
}: {
  id: string
  labelledBy: string
  words: readonly string[]
  onChange: (words: string[]) => void
  /** What is typed and not yet a chip: kept by the form, saved too. */
  pending: string
  onPendingChange: (text: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const add = (text: string) => {
    const word = text.trim()
    onPendingChange('')
    if (word && !words.includes(word)) onChange([...words, word])
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      add(pending)
    } else if (event.key === 'Backspace' && pending === '' && words.length) {
      onChange(words.slice(0, -1))
    }
  }
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      onClick={() => input.current?.focus()}
    >
      {words.map((word) => (
        <span
          key={word}
          className={cn(
            CHIP_CLASS,
            'bg-primary/12 text-primary hover:bg-primary/15 inline-flex items-center gap-1 pr-1',
          )}
        >
          {word}
          <button
            type="button"
            aria-label={`Retirer ${word}`}
            className="touch-hitbox hover:bg-primary/15 grid size-6 place-items-center rounded-full"
            onClick={(event) => {
              event.stopPropagation()
              onChange(words.filter((w) => w !== word))
            }}
          >
            <XIcon className="size-3.5" aria-hidden />
          </button>
        </span>
      ))}
      <input
        ref={input}
        id={id}
        aria-labelledby={labelledBy}
        autoComplete="off"
        autoCapitalize="characters"
        enterKeyHint="done"
        placeholder={words.length ? '+ mot' : 'CAMILLE MARTIN'}
        value={pending}
        onChange={(event) => {
          const text = event.target.value
          // A comma typed or pasted closes the chips before it.
          if (text.includes(',')) {
            const parts = text.split(',')
            const last = parts.pop() ?? ''
            const added = parts.map((p) => p.trim()).filter(Boolean)
            onChange([...words, ...added.filter((p) => !words.includes(p))])
            onPendingChange(last)
          } else onPendingChange(text)
        }}
        onKeyDown={onKeyDown}
        onBlur={() => add(pending)}
        className="placeholder:text-muted-foreground h-8 min-w-24 flex-1 bg-transparent text-base outline-none"
      />
    </div>
  )
}

/** The words saved: the chips and what is still typed. */
export function wordsToSave(words: readonly string[], pending: string) {
  const last = pending.trim()
  return last && !words.includes(last) ? [...words, last] : [...words]
}

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

/**
 * The usual day of the repayments (#1245): 1 to 31 then « Fin » (none: the
 * end of the month), one line that scrolls sideways, opened on the chosen
 * day.
 */
export function DayPicker({
  value,
  onChange,
  labelledBy,
}: {
  value: number | null
  onChange: (day: number | null) => void
  labelledBy: string
}) {
  const [strip, setStrip] = useState<HTMLDivElement | null>(null)
  // The chosen day is brought into view when the strip appears.
  const ref = (node: HTMLDivElement | null) => {
    if (!node || node === strip) return
    setStrip(node)
    const on = node.querySelector<HTMLElement>('[aria-checked=true]')
    if (on)
      node.scrollLeft =
        on.offsetLeft - node.clientWidth / 2 + on.clientWidth / 2
  }
  const key = (day: number | null, label: string) => {
    const on = value === day
    return (
      <button
        key={label}
        type="button"
        role="radio"
        aria-checked={on}
        aria-label={day === null ? 'Fin du mois' : `Le ${day}`}
        onClick={() => onChange(day)}
        className={cn(
          'grid h-8 shrink-0 place-items-center rounded-full text-sm font-medium tabular-nums transition-colors outline-none',
          'focus-visible:ring-ring/85 focus-visible:ring-3',
          'min-w-8 px-2',
          on
            ? 'key-primary'
            : 'bg-glass-fill hover:bg-foreground/10 text-foreground',
        )}
      >
        {label}
      </button>
    )
  }
  return (
    <div
      ref={ref}
      role="radiogroup"
      aria-labelledby={labelledBy}
      className="-mx-3 flex gap-1.5 overflow-x-auto overscroll-x-contain px-3 pb-1 [scrollbar-width:none]"
    >
      {DAYS.map((day) => key(day, String(day)))}
      {key(null, 'Fin')}
    </div>
  )
}
