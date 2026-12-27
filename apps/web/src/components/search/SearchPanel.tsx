import { useNavigate } from '@tanstack/react-router'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import {
  Kbd,
  SearchField,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  cn,
  useIsMobile,
} from '@capi/ui'
import {
  SEARCH_GROUP_LIMIT,
  searchEverything,
} from '@capi/shared/search-everything'
import { SheetScroll } from '#/components/sheets'
import { setSearchOpen, toggleSearch, useSearchOpen } from '#/lib/search-open'
import { useSearchEntries } from './entries'
import type { OperationEntry, SearchEntry } from './entries'
import { useOperations } from './use-operations'

type Row = SearchEntry | OperationEntry

interface Group {
  key: string
  label: string
  rows: Row[]
}

/** One height whatever is found: only the list moves (the owner, #1279). */
const STEADY = cn(
  'data-[side=bottom]:h-[min(88dvh,calc(100dvh-var(--keyboard-inset,0px)-2rem))]',
  'data-[side=center]:h-[min(32rem,calc(100svh-2rem))] data-[side=center]:sm:max-w-xl',
)

/**
 * The search that finds anything (#1570, the owner's « Liste par groupes »,
 * 2026-12-27): one field, the results under a small title per kind, pages
 * first, operations last. A half panel on a phone, opened by the header's
 * magnifier; a centred window on a computer, opened by the sidebar's row or
 * ⌘K / Ctrl K, driven by the keyboard alone (↑ ↓, Entrée, Échap). Mounted
 * once by the authenticated layout.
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
        <SheetTitle className="sr-only">Rechercher dans Capi</SheetTitle>
        <SheetDescription className="sr-only">
          Pages, comptes, abonnements, personnes, enveloppes, catégories et
          opérations
        </SheetDescription>
        <SearchBody showKeys={!isMobile} />
      </SheetContent>
    </Sheet>
  )
}

function SearchBody({ showKeys }: { showKeys: boolean }) {
  const [typed, setTyped] = useState('')
  const [active, setActive] = useState(0)
  const navigate = useNavigate()
  const listId = useId()
  const list = useRef<HTMLDivElement>(null)
  const entries = useSearchEntries()
  const operations = useOperations(typed)

  const groups = useMemo<Group[]>(() => {
    // Nothing typed: the first pages, a way to any of them in one tap.
    if (typed.trim() === '') {
      const pages = entries
        .filter((entry) => entry.kind === 'page')
        .slice(0, SEARCH_GROUP_LIMIT + 1)
      return [{ key: 'page', label: 'Pages', rows: pages }]
    }
    const found: Group[] = searchEverything(entries, typed).map((group) => ({
      key: group.kind,
      label: group.label,
      rows: group.items,
    }))
    if (operations.length > 0) {
      found.push({ key: 'operation', label: 'Opérations', rows: operations })
    }
    return found
  }, [entries, operations, typed])
  const rows = groups.flatMap((group) => group.rows)
  const current = Math.min(active, rows.length - 1)

  function openRow(row: Row | undefined) {
    if (!row) return
    setSearchOpen(false)
    void navigate(row.target)
  }

  function move(by: number) {
    if (rows.length === 0) return
    const next = (current + by + rows.length) % rows.length
    setActive(next)
    list.current
      ?.querySelector(`[data-row="${next}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') move(1)
    else if (event.key === 'ArrowUp') move(-1)
    else if (event.key === 'Enter') openRow(rows[current])
    else return
    event.preventDefault()
  }

  let index = -1
  return (
    <>
      <div className="px-3 pt-5 pb-2 md:p-3">
        <SearchField
          value={typed}
          onValueChange={(value) => {
            setTyped(value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
          placeholder="Rechercher"
          aria-label="Rechercher dans Capi"
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            rows.length > 0 ? `${listId}-${current}` : undefined
          }
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          className="h-[52px] rounded-2xl"
        />
      </div>
      <SheetScroll
        ref={list}
        id={listId}
        role="listbox"
        aria-label="Résultats"
        className="px-3 pt-0 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {rows.length === 0 && (
          <p className="text-muted-foreground py-10 text-center text-sm">
            Rien trouvé
          </p>
        )}
        {groups.map((group) =>
          group.rows.length === 0 ? null : (
            <div key={group.key} role="group" aria-label={group.label}>
              <h3 className="text-muted-foreground px-3 pt-3 pb-1 text-xs font-semibold">
                {group.label}
              </h3>
              {group.rows.map((row) => {
                index += 1
                const at = index
                return (
                  <ResultRow
                    key={`${group.key}-${row.id}`}
                    id={`${listId}-${at}`}
                    at={at}
                    current={at === current}
                    mark={row.mark}
                    name={row.name}
                    detail={row.detail}
                    onPoint={() => setActive(at)}
                    onOpen={() => openRow(row)}
                  />
                )
              })}
            </div>
          ),
        )}
      </SheetScroll>
      {showKeys && (
        <div
          aria-hidden
          className="text-muted-foreground flex items-center gap-4 px-6 py-3 text-xs"
        >
          <KeyHint keys="↑↓" does="choisir" />
          <KeyHint keys="↵" does="ouvrir" />
          <KeyHint keys="esc" does="fermer" />
        </div>
      )}
    </>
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

/**
 * A result: its mark, its name, a few words or a figure at the end. The
 * current one (the keyboard's, or under the pointer) is tinted on a
 * computer only: a phone has no current row.
 */
function ResultRow({
  id,
  at,
  current,
  mark,
  name,
  detail,
  onPoint,
  onOpen,
}: {
  id: string
  at: number
  current: boolean
  mark: ReactNode
  name: string
  detail?: string
  onPoint: () => void
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      id={id}
      role="option"
      aria-selected={current}
      data-row={at}
      // The field keeps the focus: the arrows go on working after a hover.
      tabIndex={-1}
      onPointerMove={onPoint}
      onClick={onOpen}
      className={cn(
        'flex min-h-[52px] w-full items-center gap-3 rounded-2xl px-3 text-left outline-none',
        'active:bg-accent md:aria-selected:bg-month-band',
      )}
    >
      <span aria-hidden className="grid size-10 shrink-0 place-items-center">
        {mark}
      </span>
      <span className="max-w-[62%] shrink-0 truncate font-semibold">
        {name}
      </span>
      {detail && (
        <span className="text-muted-foreground ml-auto min-w-0 truncate text-xs tabular-nums">
          {detail}
        </span>
      )}
    </button>
  )
}
