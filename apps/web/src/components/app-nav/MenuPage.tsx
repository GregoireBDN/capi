import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { CheckIcon, LayoutGridIcon, PencilIcon } from 'lucide-react'
import { useState } from 'react'
import { menuBlocks, menuLook, TODO_LOOK } from '@capi/shared/menu-list'
import { Button, CountPill, NavRow, NavRows } from '@capi/ui'
import { owedSummaryQuery } from '#/components/owed'
import { useTodos } from '#/components/todos'
import { useModuleOn, useModules } from '#/lib/modules'
import { ROUTES } from '#/lib/routes'
import { PageHeader, PageTile } from '#/components/app-shell'
import { ActionPill, Glyph, SectionTitle } from '#/components/shared'
import { useSidebarPages } from '#/lib/sidebar-pages'
import { PagesEditor } from './PagesEditor'
import {
  MENU_ITEMS,
  NAV_GROUPS,
  isMenuPage,
  shownNavGroups,
  sidebarEntries,
} from './nav-items'
import type { NavItem } from './nav-items'

/**
 * The phone's Menu screen (#709, the owner's « B · Le + au centre »): what
 * has no place in the tab bar, two taps from any page, never Réglages (the
 * header's wheel, `SettingsKey`): the pages in blocks with solid icons, like
 * Réglages (#1934, `@capi/shared/menu-list`), in the sidebar's order
 * (`MENU_ITEMS`). On a computer it is the sidebar's « Menu » entry (#1475): the
 * pages the sidebar does not hold, and « Modifier » to drag every page to
 * its place (`ComputerPages`).
 */
export function MenuPage() {
  // What people owe the owner (#359), under « Remboursements ».
  const owed =
    useQuery({
      ...owedSummaryQuery,
      enabled: useModuleOn('shared-expenses'),
    }).data?.owedToMe.totalCents ?? 0
  // The pages of the modules that are on (#982).
  const isOn = useModules()
  const pages = shownNavGroups(
    [{ label: '', items: MENU_ITEMS }],
    isOn,
  ).flatMap((group) => group.items)
  const todos = useTodos()
  // While he sorts the pages on a computer, only the two columns show.
  const [editing, setEditing] = useState(false)
  return (
    <div className="@container space-y-[13px]">
      <PageHeader
        title="Menu"
        leading={<PageTile icon={<LayoutGridIcon />} />}
      />

      {/* What is waiting (#949), only while something waits: its own
          screen, the count the Menu tab carries. */}
      {todos.length > 0 && (
        <NavRows
          aria-label="À faire"
          className={editing ? 'md:hidden' : undefined}
        >
          <NavRow
            asChild
            icon={<Glyph name={TODO_LOOK.glyph} />}
            label="À faire"
            tone={TODO_LOOK.tone}
            end={<CountPill value={todos.length} label="à faire" />}
          >
            <Link to={ROUTES.todo} />
          </NavRow>
        </NavRows>
      )}

      <ComputerPages
        owedCents={owed}
        editing={editing}
        setEditing={setEditing}
      />

      <nav aria-label="Toutes les pages" className="md:hidden">
        <PageBlocks pages={pages} owedCents={owed} />
      </nav>
    </div>
  )
}

/**
 * The Menu on a computer (#1475, the owner's ask): the pages out of the
 * sidebar in blocks, like the phone's Menu, in his order. « Modifier » opens
 * the two columns where he drags every page to its place (`PagesEditor`),
 * alone on the page with « Terminé » under them;
 * the choice is kept in this browser (`useSidebarPages`).
 */
function ComputerPages({
  owedCents,
  editing,
  setEditing,
}: {
  owedCents: number
  editing: boolean
  setEditing: (editing: boolean) => void
}) {
  const chosen = useSidebarPages()
  const { main, more } = sidebarEntries(
    shownNavGroups(NAV_GROUPS, useModules()),
    chosen,
  )
  if (editing) {
    return (
      <PagesEditor
        main={main}
        more={more}
        chosen={chosen}
        end={
          <Button onClick={() => setEditing(false)}>
            <CheckIcon aria-hidden />
            Terminé
          </Button>
        }
      />
    )
  }
  return (
    <nav aria-label="Autres pages" className="space-y-2 max-md:hidden">
      <SectionTitle
        title="Pages"
        end={
          <ActionPill
            icon={<PencilIcon aria-hidden />}
            label="Modifier"
            onClick={() => setEditing(true)}
          />
        }
      />
      <PageBlocks pages={more} owedCents={owedCents} />
    </nav>
  )
}

/** The pages in their blocks, a card each. */
function PageBlocks({
  pages,
  owedCents,
}: {
  pages: readonly NavItem[]
  owedCents: number
}) {
  return (
    <div className="space-y-[13px]">
      {menuBlocks(pages.filter(isMenuPage), (item) => item.to).map(
        ({ label, tone, items }) => (
          <NavRows key={items[0].to} aria-label={label}>
            {items.map((item) => {
              // A dot, never the figure: every row stays the same.
              const owed = item.badge === 'owedTotal' && owedCents > 0
              return (
                <NavRow
                  key={item.to}
                  asChild
                  icon={<Glyph name={menuLook(item.to).glyph} />}
                  label={item.label}
                  tone={tone}
                  dot={owed}
                  dotLabel={owed ? 'On me doit de l’argent' : undefined}
                >
                  <Link to={item.to} />
                </NavRow>
              )
            })}
          </NavRows>
        ),
      )}
    </div>
  )
}
