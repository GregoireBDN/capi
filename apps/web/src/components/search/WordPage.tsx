import { SearchIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { SheetBar, SheetDescription, cn } from '@capi/ui'
import { nameableGroups } from '@capi/shared/own-words'
import { SheetScroll } from '#/components/sheets'
import { ASK_PILL } from './AskField'
import type { SearchEntry } from './entries'
import { useNameables } from './own-words'
import type { Nameable } from './own-words'
import { SearchResults } from './SearchResults'
import { useRowKeys } from './use-row-keys'

/**
 * « « La salle », c'est… » (#1712), a page of the conversation's own panel:
 * the user picks what a word of theirs names, among what they have.
 */
export function WordPage({
  word,
  entries,
  onPhone,
  onPick,
  onBack,
}: {
  word: string
  entries: readonly SearchEntry[]
  /** Its keyboard waits for a tap: the list is seen whole. */
  onPhone: boolean
  onPick: (item: Nameable) => void
  onBack: () => void
}) {
  const [typed, setTyped] = useState('')
  const listId = useId()
  const list = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const groups = nameableGroups(useNameables(entries), typed).map(
    ({ label, items }) => ({ key: label, label, rows: items }),
  )
  const { current, setActive, onKeyDown } = useRowKeys(
    list,
    groups.flatMap(({ rows }) => rows),
    (item) => item && onPick(item),
  )
  useEffect(() => {
    if (!onPhone) field.current?.focus()
  }, [onPhone])

  return (
    <>
      <SheetBar title={`« ${word} », c’est…`} onBack={onBack} />
      <SheetDescription className="sr-only">
        Choisissez ce que ce mot veut dire pour vous
      </SheetDescription>
      <SheetScroll
        ref={list}
        id={listId}
        role="listbox"
        aria-label="Ce que ce mot peut dire"
        className="px-[16px] pb-[12px]"
      >
        <SearchResults
          listId={listId}
          groups={groups}
          current={current}
          onPoint={setActive}
          onOpen={onPick}
          none="Rien à ce nom."
        />
      </SheetScroll>
      <div className="shrink-0 px-[16px] pt-[4px] pb-[max(16px,env(safe-area-inset-bottom))]">
        <div
          className={cn(ASK_PILL, 'has-[input:focus]:field-focus pr-[18px]')}
        >
          <SearchIcon aria-hidden className="text-primary size-5 shrink-0" />
          <input
            ref={field}
            type="text"
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={
              current < 0 ? undefined : `${listId}-${current}`
            }
            aria-label="Chercher"
            placeholder="Un magasin, un compte, un nom…"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            className="placeholder:text-muted-foreground h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none"
          />
        </div>
      </div>
    </>
  )
}
