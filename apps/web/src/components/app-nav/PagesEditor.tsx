import { LayoutGridIcon, PanelLeftIcon, PinIcon } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { menuLook } from '@capi/shared/menu-list'
import { NavTile, cn } from '@capi/ui'
import { Glyph, TREMBLING, TREMBLING_ODD } from '#/components/shared'
import { saveSidebarPages } from '#/lib/sidebar-pages'
import type { SidebarPages } from '#/lib/sidebar-pages'
import { isMenuPage, isSidebarFixed, navKey } from './nav-items'
import type { NavItem } from './nav-items'
import { keySlot, movePage, usePageDrag } from './page-lists'
import type { ListId, PageDrag, PageLists, Slot } from './page-lists'

/**
 * « Modifier » on the computer's Menu (#1475, the owner's ask): two columns,
 * the sidebar's pages and the Menu's, one row per page. A row is dragged
 * inside its column or into the other one, so he chooses both where a page
 * is and the order; the dashboard stays pinned first in the sidebar. No grip
 * (the owner, 2027-01-01): the rows that move tremble while this is open. From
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
    lists[list].map((key, index) => {
      const item = items.get(key)
      if (!item) return null
      return (
        <li key={key} ref={row(key)} style={dragStyle(drag, key)}>
          <PageRow
            item={item}
            lifted={drag?.key === key}
            odd={index % 2 === 1}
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
    <div className="flex flex-col gap-4 max-md:hidden">
      <div className="grid grid-cols-2 items-stretch gap-4">
        <PagesColumn id="pages-bar" title="Barre" icon={<PanelLeftIcon />}>
          <ul ref={column('bar')} className={COLUMN_ROWS}>
            {fixed.map((item) => (
              <li key={item.to}>
                <PageRow item={item} />
              </li>
            ))}
            {rows('bar')}
          </ul>
        </PagesColumn>
        <PagesColumn id="pages-menu" title="Menu" icon={<LayoutGridIcon />}>
          <ul ref={column('menu')} className={COLUMN_ROWS}>
            {rows('menu')}
          </ul>
        </PagesColumn>
      </div>
      {/* As wide as the two trays, like a panel's « Enregistrer ». */}
      <div className="[&>*]:rounded-card [&>*]:min-h-12 [&>*]:w-full">
        {end}
      </div>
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

const COLUMN_ROWS = 'flex grow flex-col gap-2'

/**
 * One of the two places, as a tray the rows sit in: its icon and its name
 * on top, the rows under, the whole tray taking a dropped row.
 */
function PagesColumn({
  id,
  title,
  icon,
  children,
}: {
  id: string
  title: string
  icon: ReactNode
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={id}
      className="track-surface flex flex-col gap-3 rounded-[calc(var(--radius-card)+0.5rem)] p-2"
    >
      <h2
        id={id}
        className="text-muted-foreground flex items-center gap-2 px-2 pt-2 font-semibold [&_svg]:size-5"
      >
        <span aria-hidden>{icon}</span>
        {title}
      </h2>
      {children}
    </section>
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
 * A page's row: its solid icon and its name; it trembles when it can be
 * dragged, and ends with a pin when it stays where it is (the dashboard).
 */
function PageRow({
  item,
  lifted = false,
  odd = false,
  onPointerDown,
  onKeyDown,
}: {
  item: NavItem
  lifted?: boolean
  odd?: boolean
  onPointerDown?: React.PointerEventHandler<HTMLElement>
  onKeyDown?: React.KeyboardEventHandler<HTMLElement>
}) {
  const look = isMenuPage(item) ? menuLook(item.to) : undefined
  const movable = onPointerDown !== undefined
  const content = (
    <>
      {look && (
        <NavTile tone={look.tone}>
          <Glyph name={look.glyph} />
        </NavTile>
      )}
      <span className="min-w-0 flex-1 truncate text-left font-semibold">
        {item.label}
      </span>
      {!movable && (
        <span
          aria-hidden
          className="text-muted-foreground shrink-0 [&_svg]:size-5"
        >
          <PinIcon />
        </span>
      )}
    </>
  )
  const surface =
    'card-surface rounded-card flex min-h-14 w-full items-center gap-3 py-2 pr-3 pl-3 select-none'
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
        TREMBLING,
        odd && TREMBLING_ODD,
        lifted && 'shadow-glass-md animate-none cursor-grabbing',
      )}
    >
      {content}
    </button>
  )
}
