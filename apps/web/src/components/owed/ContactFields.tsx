import { cn } from '@capi/ui'
import { ArrowDownLeftIcon, PlusIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import type { CSSProperties, KeyboardEvent } from 'react'

// MOCKUP (#1245, round 3): x Pastilles, y Bloc, z Lignes.
export type WordsLook = 'x' | 'y' | 'z'
export function mockLook(): WordsLook {
  if (typeof localStorage === 'undefined') return 'x'
  const v = localStorage.getItem('capi.contact-mock')
  return v === 'y' || v === 'z' ? v : 'x'
}

const GREEN = { '--fill': 'var(--chart-income)' } as CSSProperties
const BLUE = { '--fill': 'var(--primary)' } as CSSProperties
const ARROW =
  'size-4 shrink-0 text-[color-mix(in_oklab,var(--chart-income)_70%,var(--foreground))]'

type Props = {
  look: WordsLook
  words: readonly string[]
  onChange: (words: string[]) => void
  /** What is typed and not yet a word: kept by the form, saved too. */
  pending: string
  onPendingChange: (text: string) => void
}

/**
 * The words of a contact's bank labels (#1245), in a colour of their own
 * (the owner: never white on white).
 */
export function WordRows(props: Props) {
  const { look, words, onChange } = props
  const remove = (word: string) => onChange(words.filter((w) => w !== word))
  if (look === 'y') {
    return (
      <ul
        aria-label="Virements"
        className="card-surface rounded-card space-y-1 p-2"
      >
        {words.map((word) => (
          <li key={word} className="flex min-h-11 items-center gap-3 pl-2">
            <ArrowDownLeftIcon className={ARROW} aria-hidden />
            <span className="min-w-0 flex-1 py-2 font-medium">{word}</span>
            <RemoveKey word={word} onRemove={remove} />
          </li>
        ))}
        <li className="pl-2">
          <AddWord {...props} inline />
        </li>
      </ul>
    )
  }
  return (
    <div className="space-y-3">
      <ul
        aria-label="Virements"
        className={look === 'x' ? 'flex flex-wrap gap-2' : 'space-y-2'}
      >
        {words.map((word) => (
          <li
            key={word}
            style={look === 'x' ? GREEN : undefined}
            className={cn(
              'flex items-center gap-2',
              look === 'x'
                ? 'flat-fill min-h-11 rounded-full pr-1 pl-4'
                : 'card-surface min-h-12 rounded-xl pr-1 pl-3',
            )}
          >
            {look === 'z' && (
              <ArrowDownLeftIcon className={ARROW} aria-hidden />
            )}
            <span className="min-w-0 flex-1 py-2 font-medium">{word}</span>
            <RemoveKey word={word} onRemove={remove} />
          </li>
        ))}
      </ul>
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
function AddWord({
  words,
  onChange,
  pending,
  onPendingChange,
  inline = false,
}: Props & { inline?: boolean }) {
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
        style={inline ? undefined : BLUE}
        onClick={() => setOpen(true)}
        className={cn(
          'text-primary flex items-center font-semibold',
          inline
            ? 'min-h-11 w-full gap-3'
            : 'flat-fill h-11 w-full justify-center gap-2 rounded-full',
        )}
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
      className={cn(
        'placeholder:text-muted-foreground text-base font-medium outline-none',
        inline
          ? 'min-h-11 w-full bg-transparent'
          : 'field-focus h-11 w-full rounded-full px-4',
      )}
    />
  )
}

/** The words with one more, trimmed, once only. */
export function wordsToSave(words: readonly string[], text: string) {
  const word = text.trim()
  return word && !words.includes(word) ? [...words, word] : [...words]
}
