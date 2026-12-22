import { ArrowDownLeftIcon, PlusIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import type { CSSProperties, KeyboardEvent } from 'react'

const BLUE = { '--fill': 'var(--primary)' } as CSSProperties
const ARROW =
  'size-4 shrink-0 text-[color-mix(in_oklab,var(--chart-income)_70%,var(--foreground))]'

type Props = {
  words: readonly string[]
  onChange: (words: string[]) => void
  /** What is typed and not yet a word: kept by the form, saved too. */
  pending: string
  onPendingChange: (text: string) => void
}

/**
 * The words of a contact's bank labels (#1245, the owner's choice
 * 2026-12-22): all the words in one block, a line each with its ✕, and
 * « Ajouter un mot » on its own under it.
 */
export function WordRows(props: Props) {
  const { words, onChange } = props
  const remove = (word: string) => onChange(words.filter((w) => w !== word))
  return (
    <div className="space-y-3">
      {words.length > 0 && (
        <ul
          aria-label="Virements"
          className="card-surface rounded-card space-y-1 py-1 pr-1 pl-3"
        >
          {words.map((word) => (
            <li key={word} className="flex min-h-11 items-center gap-3">
              <ArrowDownLeftIcon className={ARROW} aria-hidden />
              <span className="min-w-0 flex-1 py-2 font-medium">{word}</span>
              <RemoveKey word={word} onRemove={remove} />
            </li>
          ))}
        </ul>
      )}
      <AddWord {...props} />
    </div>
  )
}

function RemoveKey({
  word,
  onRemove,
}: {
  word: string
  onRemove: (word: string) => void
}) {
  return (
    <button
      type="button"
      aria-label={`Retirer ${word}`}
      className="text-muted-foreground hover:text-foreground touch-hitbox grid size-9 shrink-0 place-items-center rounded-full"
      onClick={() => onRemove(word)}
    >
      <XIcon className="size-4" aria-hidden />
    </button>
  )
}

/** « + Ajouter un mot »: a key that becomes the field once tapped. */
function AddWord({ words, onChange, pending, onPendingChange }: Props) {
  const [open, setOpen] = useState(false)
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
  if (!open && pending === '') {
    return (
      <button
        type="button"
        style={BLUE}
        onClick={() => setOpen(true)}
        className="flat-fill text-primary flex h-11 w-full items-center justify-center gap-2 rounded-full font-semibold"
      >
        <PlusIcon className="size-4" aria-hidden />
        Ajouter un mot
      </button>
    )
  }
  return (
    <input
      autoFocus
      aria-label="Ajouter un mot de ses virements"
      autoComplete="off"
      autoCapitalize="characters"
      enterKeyHint="done"
      placeholder="Mot du virement"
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
      onBlur={() => {
        add(pending)
        setOpen(false)
      }}
      className="placeholder:text-muted-foreground field-focus h-11 w-full rounded-full px-4 text-base font-medium outline-none"
    />
  )
}

/** The words with one more, trimmed, once only. */
export function wordsToSave(words: readonly string[], text: string) {
  const word = text.trim()
  return word && !words.includes(word) ? [...words, word] : [...words]
}
