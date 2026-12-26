import { GripVerticalIcon, PinIcon } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { NAV_TILE_TONES, cn } from '@capi/ui'
import { SectionTitle } from '#/components/shared'
import { saveSidebarPages } from '#/lib/sidebar-pages'
import type { SidebarPages } from '#/lib/sidebar-pages'
import { isSidebarFixed, navKey } from './nav-items'
import type { NavItem } from './nav-items'
import { keySlot, movePage, usePageDrag } from './page-lists'
import type { ListId, PageDrag, PageLists, Slot } from './page-lists'

/**
 * « Modifier » on the computer's Menu (#1475, the owner's ask): two columns,
 * the sidebar's pages and the Menu's, one row per page. A row is dragged
 * inside its column or into the other one, so he chooses both where a page
 * is and the order; the dashboard stays pinned first in the sidebar. From
 * the keyboard, ↑ ↓ move the focused row, ← → send it to the other column.
 * Saved at each move (`saveSidebarPages`): the sidebar follows at once.
 */
export function PagesEditor({
  main,
  more,
  chosen,
  end,
}: {
  /** The sidebar's pages, the dashboard first. */
  main: readonly NavItem[]
  /** The Menu's pages. */
  more: readonly NavItem[]
  /** What is stored, to keep the place of switched-off modules' pages. */
  chosen: SidebarPages | null
  /** « Terminé », under the two columns. */
  end: ReactNode
}) {
  const fixed = main.filter(isSidebarFixed)
  const items = new Map([...main, ...more].map((item) => [navKey(item), item]))
  const lists: PageLists = {
    bar: main.filter((item) => !isSidebarFixed(item)).map(navKey),
    menu: more.map(navKey),
  }

  function move(key: string, slot: Slot) {
    const next = movePage(lists, key, slot)
    // A page not shown now (its module is off) keeps the list it was in.
    const hidden = (list: ListId) =>
      (chosen?.[list] ?? []).filter((entry) => !items.has(entry))
    saveSidebarPages({
      bar: [...next.bar, ...hidden('bar')],
      menu: [...next.menu, ...hidden('menu')],
    })
  }

  const { drag, column, row, start } = usePageDrag(lists, move)

  const rows = (list: ListId) =>
    lists[list].map((key) => {
      const item = items.get(key)
      if (!item) return null
      return (
        <li key={key} ref={row(key)} style={dragStyle(drag, key)}>
          <PageRow
            item={item}
            lifted={drag?.key === key}
            onPointerDown={(event) => start(key, event)}
            onKeyDown={(event) => {
              const slot = keySlot(lists, key, event.key)
              if (!slot) return
              event.preventDefault()
              move(key, slot)
            }}
          />
        </li>
      )
    })

  return (
    <div className="flex flex-col gap-8 max-md:hidden">
      <div className="grid grid-cols-2 items-stretch gap-6">
        <section aria-labelledby="pages-bar" className="flex flex-col gap-2">
          <SectionTitle id="pages-bar" title="Barre" />
          <ul ref={column('bar')} className="flex grow flex-col gap-2.5">
            {fixed.map((item) => (
              <li key={item.to}>
                <PageRow item={item} />
              </li>
            ))}
            {rows('bar')}
          </ul>
        </section>
        <section aria-labelledby="pages-menu" className="flex flex-col gap-2">
          <SectionTitle id="pages-menu" title="Menu" />
          <ul ref={column('menu')} className="flex grow flex-col gap-2.5">
            {rows('menu')}
          </ul>
        </section>
      </div>
      <div className="flex justify-center [&>*]:min-w-48">{end}</div>
      {drag && (
        <span
          aria-hidden
          data-testid="page-drop-mark"
          className="bg-primary pointer-events-none fixed z-[60] rounded-full"
          style={drag.mark}
        />
      )}
    </div>
  )
}

/** The dragged row follows the pointer, above the others. */
function dragStyle(drag: PageDrag | null, key: string): CSSProperties {
  if (drag?.key !== key) return {}
  return {
    transform: `translate(${drag.dx}px, ${drag.dy}px)`,
    position: 'relative',
    zIndex: 50,
    pointerEvents: 'none',
    // The line that marks its place shows through it.
    opacity: 0.85,
  }
}

/**
 * A page's row: its icon on its hue, its name, then the grip that says it
 * can be dragged, or a pin when it stays where it is (the dashboard).
 */
function PageRow({
  item,
  lifted = false,
  onPointerDown,
  onKeyDown,
}: {
  item: NavItem
  lifted?: boolean
  onPointerDown?: React.PointerEventHandler<HTMLElement>
  onKeyDown?: React.KeyboardEventHandler<HTMLElement>
}) {
  const Icon = item.icon
  const movable = onPointerDown !== undefined
  const content = (
    <>
      <span
        aria-hidden
        className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-[color-mix(in_srgb,var(--tile)_14%,transparent)] text-[color-mix(in_oklab,var(--tile)_78%,var(--foreground))] [&_svg]:size-5"
        style={
          { '--tile': NAV_TILE_TONES[item.tone ?? 'muted'] } as CSSProperties
        }
      >
        <Icon />
      </span>
      <span className="min-w-0 flex-1 truncate text-left font-semibold">
        {item.label}
      </span>
      <span
        aria-hidden
        className="text-muted-foreground shrink-0 [&_svg]:size-5"
      >
        {movable ? <GripVerticalIcon /> : <PinIcon />}
      </span>
    </>
  )
  const surface =
    'card-surface rounded-card flex min-h-14 w-full items-center gap-3 py-2 pr-3 pl-2 select-none'
  if (!movable) {
    return (
      <div className={surface} title="Toujours en premier">
        {content}
      </div>
    )
  }
  return (
    <button
      type="button"
      aria-label={`Déplacer ${item.label}`}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      className={cn(
        surface,
        'focus-visible:ring-ring/50 cursor-grab touch-none outline-none focus-visible:ring-3',
        lifted && 'shadow-glass-md cursor-grabbing',
      )}
    >
      {content}
    </button>
  )
}
