import { IconDisc } from '@capi/ui'
import { ArrowDownLeftIcon, PlusIcon, XIcon } from 'lucide-react'
import type { KeyboardEvent } from 'react'

/**
 * The words of a contact's bank labels (#1245, the owner's « 1 · Liste »):
 * one white row per word with its ✕, then a row to add one (Entrée, a
 * comma or leaving the field makes it a word). No sentence: the green
 * incoming arrow says what they are.
 */
export function WordRows({
  words,
  onChange,
  pending,
  onPendingChange,
}: {
  words: readonly string[]
  onChange: (words: string[]) => void
  /** What is typed and not yet a word: kept by the form, saved too. */
  pending: string
  onPendingChange: (text: string) => void
}) {
  const add = (text: string) => {
    onPendingChange('')
    onChange(wordsToSave(words, text))
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      add(pending)
    }
  }
  return (
    <ul className="card-surface rounded-card py-1" aria-label="Virements">
      {words.map((word) => (
        <li key={word} className="flex min-h-12 items-center gap-3 px-3">
          <IconDisc color="var(--chart-income)" tone="tint" size="sm">
            <ArrowDownLeftIcon />
          </IconDisc>
          <span className="min-w-0 flex-1 py-2 font-medium">{word}</span>
          <button
            type="button"
            aria-label={`Retirer ${word}`}
            className="text-muted-foreground hover:text-foreground touch-hitbox grid size-7 place-items-center rounded-full"
            onClick={() => onChange(words.filter((w) => w !== word))}
          >
            <XIcon className="size-4" aria-hidden />
          </button>
        </li>
      ))}
      <li className="flex min-h-12 items-center gap-3 px-3">
        <IconDisc color="var(--primary)" tone="tint" size="sm">
          <PlusIcon />
        </IconDisc>
        <input
          aria-label="Ajouter un mot de ses virements"
          autoComplete="off"
          autoCapitalize="characters"
          enterKeyHint="done"
          placeholder="Ajouter un mot"
          value={pending}
          onChange={(event) => {
            const text = event.target.value
            // A comma typed or pasted closes the words before it.
            if (!text.includes(',')) return onPendingChange(text)
            const parts = text.split(',')
            const last = parts.pop() ?? ''
            onChange(parts.reduce(wordsToSave, [...words]))
            onPendingChange(last)
          }}
          onKeyDown={onKeyDown}
          onBlur={() => add(pending)}
          className="placeholder:text-primary min-w-0 flex-1 bg-transparent text-base font-medium outline-none"
        />
      </li>
    </ul>
  )
}

/** The words with one more, trimmed, once only. */
export function wordsToSave(words: readonly string[], text: string) {
  const word = text.trim()
  return word && !words.includes(word) ? [...words, word] : [...words]
}
