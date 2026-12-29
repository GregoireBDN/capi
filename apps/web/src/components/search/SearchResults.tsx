import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@capi/ui'
import {
  SEARCH_GROUP_LIMIT,
  searchEverything,
} from '@capi/shared/search-everything'
import type { OperationEntry, SearchEntry } from './entries'

export type Row = SearchEntry | OperationEntry

interface Group {
  key: string
  label: string
  rows: Row[]
}

/** What is typed finds, by kind: pages first, operations last. */
export function useGroups(
  typed: string,
  entries: readonly SearchEntry[],
  operations: OperationEntry[],
): Group[] {
  return useMemo<Group[]>(() => {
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
}

/** The results under a small title per kind (#1570, « Liste par groupes »). */
export function SearchResults({
  listId,
  groups,
  current,
  onPoint,
  onOpen,
}: {
  listId: string
  groups: readonly Group[]
  /** The keyboard's row. */
  current: number
  onPoint: (at: number) => void
  onOpen: (row: Row) => void
}) {
  let index = -1
  return groups.map((group) =>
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
              onPoint={() => onPoint(at)}
              onOpen={() => onOpen(row)}
            />
          )
        })}
      </div>
    ),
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
