import { useNavigate } from '@tanstack/react-router'
import type { NavigateOptions } from '@tanstack/react-router'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import {
  Kbd,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  cn,
  useIsMobile,
} from '@capi/ui'
import {
  operationsOf,
  periodSearch,
  pillsAfter,
} from '@capi/shared/conversation'
import { SheetScroll } from '#/components/sheets'
import { setSearchOpen, toggleSearch, useSearchOpen } from '#/lib/search-open'
import type { BubbleKeys } from './AnswerBubble'
import { AskField } from './AskField'
import { AskPills } from './AskPills'
import { Conversation } from './Conversation'
import { operationTarget, useSearchEntries } from './entries'
import type { SearchEntry } from './entries'
import { SearchResults, useGroups } from './SearchResults'
import type { Row } from './SearchResults'
import { useConversation } from './use-conversation'
import type { CapiAsking } from './use-conversation'
import { useOperations } from './use-operations'

/** One height whatever is found: only the list moves (the owner, #1279). */
const STEADY = cn(
  'data-[side=bottom]:h-[min(88dvh,calc(100dvh-var(--keyboard-inset,0px)-2rem))]',
  'data-[side=center]:h-[min(40rem,calc(100svh-2rem))] data-[side=center]:sm:max-w-xl',
)

/**
 * The one field of Capi (#1570, #1670): what is typed finds a page, an
 * account, an operation as it goes (« Liste par groupes », 2026-12-27);
 * sent, it is a question, answered in bubbles (« En bulles », 2026-12-29).
 * A half panel on a phone, opened by the dashboard's field or the header's
 * magnifier; a centred window on a computer, also opened by the sidebar's
 * row or ⌘K / Ctrl K, driven by the keyboard alone (↑ ↓, Entrée, Échap).
 * Mounted once by the authenticated layout.
 */
export function SearchPanel() {
  const open = useSearchOpen()
  const isMobile = useIsMobile()

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key.toLowerCase() !== 'k') return
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return
      event.preventDefault()
      toggleSearch()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // A page left with the panel open (sign-out) does not find it open again.
  useEffect(() => () => setSearchOpen(false), [])

  return (
    <Sheet open={open} onOpenChange={setSearchOpen}>
      <SheetContent
        side={isMobile ? 'bottom' : 'center'}
        showCloseButton={isMobile}
        // The field is what the panel is for: it takes the focus at once,
        // on a phone too (its keyboard opens with the panel).
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          const panel = event.currentTarget as HTMLElement | null
          panel?.querySelector('input')?.focus()
        }}
        className={cn(
          'flex flex-col gap-0 overflow-hidden outline-none data-[side=bottom]:pb-0 data-[side=center]:overflow-hidden data-[side=center]:p-0',
          STEADY,
        )}
      >
        <SheetTitle className="sr-only">Demander à Capi</SheetTitle>
        <SheetDescription className="sr-only">
          Une question sur votre argent, ou un mot pour trouver une page, un
          compte, une opération
        </SheetDescription>
        <SearchBody onPhone={isMobile} />
      </SheetContent>
    </Sheet>
  )
}

function SearchBody({ onPhone }: { onPhone: boolean }) {
  const [typed, setTyped] = useState('')
  const [active, setActive] = useState(0)
  const listId = useId()
  const list = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const entries = useSearchEntries()
  const operations = useOperations(typed)
  const groups = useGroups(typed, entries, operations.rows)
  const { turns, ask, asking } = useConversation()
  const { openRow, keys } = usePanelKeys(entries, send)

  const talking = turns.length > 0
  const rows = talking ? [] : groups.flatMap((group) => group.rows)
  const current = Math.min(active, rows.length - 1)
  const pills = pillsAfter(turns)

  function change(value: string) {
    setTyped(value)
    setActive(0)
  }

  function send(next: CapiAsking) {
    if (asking) return
    change('')
    // The answer is read whole, not above the keyboard.
    if (onPhone) (document.activeElement as HTMLElement | null)?.blur()
    else field.current?.focus()
    void ask(next)
  }

  function askTyped() {
    const question = typed.trim()
    if (question) send({ question })
    else field.current?.focus()
  }

  function move(by: number) {
    if (rows.length === 0) return
    const next = (current + by + rows.length) % rows.length
    setActive(next)
    list.current
      ?.querySelector(`[data-row="${next}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }

  /** On a computer the tinted row opens; a phone has none, its key asks. */
  function enter() {
    const row = rows.at(current)
    const old = operations.old && operations.rows.some((one) => one === row)
    if (row && !onPhone && !old) openRow(row)
    else askTyped()
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown') move(1)
    else if (event.key === 'ArrowUp') move(-1)
    else if (event.key === 'Enter') enter()
    else return
    event.preventDefault()
  }

  return (
    <>
      <SheetScroll
        ref={list}
        className={cn(
          'relative px-[16px] pt-[24px] pb-[12px]',
          // The bubbles fade under the grabber.
          talking &&
            '[mask-image:linear-gradient(to_bottom,transparent_4px,black_28px)]',
        )}
        {...(!talking && {
          id: listId,
          role: 'listbox',
          'aria-label': 'Résultats',
        })}
      >
        {talking ? (
          <Conversation turns={turns} keys={keys} scroller={list} />
        ) : (
          <SearchResults
            listId={listId}
            groups={groups}
            current={current}
            onPoint={setActive}
            onOpen={openRow}
          />
        )}
        {!talking && rows.length === 0 && (
          <p className="text-muted-foreground py-10 text-center text-sm">
            Rien à ce nom. Envoyez pour demander.
          </p>
        )}
      </SheetScroll>
      <div className="shrink-0 space-y-[12px] px-[16px] pt-[4px] pb-[max(16px,env(safe-area-inset-bottom))]">
        {talking && typed === '' && (
          <div className="-mx-[16px] flex gap-[12px] overflow-x-auto px-[16px] [scrollbar-width:none] empty:hidden [&::-webkit-scrollbar]:hidden">
            <AskPills
              askings={pills.next}
              onAsk={send}
              // All in sight on a computer, where nothing says it slides.
              className="md:flex-wrap"
            />
            <AskPills title="Plutôt :" askings={pills.instead} onAsk={send} />
          </div>
        )}
        <AskField
          ref={field}
          onAsk={askTyped}
          value={typed}
          onChange={(event) => change(event.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Demander à Capi ou rechercher"
          {...(!talking && {
            role: 'combobox',
            'aria-expanded': true,
            'aria-controls': listId,
            'aria-autocomplete': 'list',
            'aria-activedescendant':
              rows.length > 0 ? `${listId}-${current}` : undefined,
          })}
        />
        {!onPhone && (
          <KeyHints
            rows={rows.length > 0}
            opens={rows.length > 0 && typed.trim() !== ''}
          />
        )}
      </div>
    </>
  )
}

/** What a tap opens, the panel closed first. */
function usePanelKeys(
  entries: readonly SearchEntry[],
  onAsk: (asking: CapiAsking) => void,
): { openRow: (row: Row) => void; keys: BubbleKeys } {
  const navigate = useNavigate()
  const things = useMemo(
    () => new Map(entries.map((one) => [`${one.kind}:${one.id}`, one])),
    [entries],
  )
  function go(target: NavigateOptions) {
    setSearchOpen(false)
    void navigate(target)
  }
  return {
    openRow: (row) =>
      'question' in row ? onAsk({ question: row.question }) : go(row.target),
    keys: {
      onAsk,
      entryOf: ({ kind, id }) => things.get(`${kind}:${id}`),
      onOpenLink: ({ page, operations, period }) =>
        go({
          // An address of the web, from `SEARCH_PAGES` or a thing's own.
          to: page,
          search: operations ? operationsOf(operations) : periodSearch(period),
        } as NavigateOptions),
      onOpenRow: (row) => {
        const target =
          row.kind === 'operation' && row.date
            ? operationTarget(row.date, row.name)
            : things.get(`${row.kind}:${row.id}`)?.target
        if (target) go(target)
      },
    },
  }
}

function KeyHints({ rows, opens }: { rows: boolean; opens: boolean }) {
  return (
    <div
      aria-hidden
      className="text-muted-foreground flex items-center gap-4 px-3 text-xs"
    >
      {rows && <KeyHint keys="↑↓" does="choisir" />}
      <KeyHint keys="↵" does={opens ? 'ouvrir' : 'demander'} />
      <KeyHint keys="esc" does="fermer" />
    </div>
  )
}

function KeyHint({ keys, does }: { keys: string; does: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <Kbd>{keys}</Kbd>
      {does}
    </span>
  )
}
