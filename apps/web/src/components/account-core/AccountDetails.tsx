import {
  cn,
  IconDisc,
  ItemRow,
  Sheet,
  SheetContent,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import type { LucideIcon } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import type { ComponentProps, ReactElement, ReactNode } from 'react'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  HalfSheetContent,
  PanelPages,
  SheetScroll,
} from '#/components/sheets'
import { SectionTitle } from '#/components/shared'

/** What a panel whose rows are edited can do (#1279). */
export interface DetailPanel {
  /** Shows an editor in place of the panel's content, ‹ coming back to it. */
  edit: (editor: (back: () => void) => ReactNode) => void
  /** Closes the panel, before another one opens. */
  close: () => void
}

/** One row of « Plus d’informations » (#447). */
interface DetailRow {
  id: string
  icon: LucideIcon
  /** The row's name, and the title of its screen. */
  label: string
  /** What it holds in a few words (« 3 · le dernier le 5 nov. »). */
  summary?: ReactNode
  /** Something waits in it (an import to validate, a gap): said in amber. */
  warning?: boolean
}

/** A row that opens a screen of its own. */
export interface DetailScreen extends DetailRow {
  /** Under the screen's title. */
  description?: ReactNode
  /**
   * The screen's body; a function when its rows are edited: it is then a half
   * panel, whose editor takes its place (never a panel over a panel, #1279).
   */
  content: ReactNode | ((panel: DetailPanel) => ReactNode)
}

/** A row that goes to a page which already shows it all (#1277). */
interface DetailLink extends DetailRow {
  /** The router link, without children. */
  link: ReactElement
}

/** A row that opens a panel of the page's own (#1282), with nothing between. */
interface DetailAction extends DetailRow {
  onOpen: () => void
}

/** What an account has that is read now and then (#447). */
export type AccountDetail = DetailScreen | DetailLink | DetailAction

const isScreen = (item: AccountDetail): item is DetailScreen =>
  'content' in item

/**
 * « Plus d’informations » (#447, the owner's « C. Lignes comme Réglages »):
 * the panels of an account read now and then, as rows at the end of its
 * page (its badge, the name, what it holds in a few words under it, ›; like
 * the wallet's keys, #294), each going to its page (`link`), opening a panel
 * the page already has (`onOpen`, #1282) or opening its own screen: from the bottom on a phone, a centred window elsewhere (#385,
 * #394). The page itself keeps what is read every time. Absent items
 * (`false`, `null`) are left out; with none, nothing shows.
 */
export function AccountDetails({
  items,
}: {
  items: (AccountDetail | false | null | undefined)[]
}) {
  // The last row opened stays while its screen closes (no empty frame).
  const [opened, setOpened] = useState<{ id: string; open: boolean } | null>(
    null,
  )
  // Read here, mounted with the page: a panel would open as a modal first.
  const isMobile = useIsMobile()
  const close = () => setOpened((was) => was && { ...was, open: false })
  const shown = items.filter((item): item is AccountDetail => !!item)
  if (shown.length === 0) return null
  const current = shown.filter(isScreen).find((item) => item.id === opened?.id)

  return (
    // One card per row (the owner, 2026-12-18: « chaque élément a un
    // truc »), its title on the page.
    <section
      aria-labelledby="account-details-title"
      className="min-w-0 space-y-1.5"
    >
      <SectionTitle id="account-details-title" title="Plus d’informations" />
      <ul className="space-y-2" aria-label="Plus d’informations">
        {shown.map((item) => (
          <li key={item.id}>
            <ItemRow
              variant="card"
              leading={
                <IconDisc
                  size="lg"
                  // Blue as in the app and Réglages, amber when it waits.
                  {...(item.warning
                    ? {
                        className:
                          'bg-warning/15 text-warning-foreground dark:text-warning',
                      }
                    : { color: 'var(--primary)', tone: 'tint' })}
                >
                  <item.icon />
                </IconDisc>
              }
              // A long name (« Relevés de portefeuille ») wraps between its
              // words on a phone rather than being cut.
              title={
                <span className="break-normal whitespace-normal">
                  {item.label}
                </span>
              }
              subtitle={
                item.summary === undefined ? undefined : (
                  <span
                    className={cn(
                      item.warning &&
                        'text-warning-foreground dark:text-warning font-medium',
                    )}
                  >
                    {item.summary}
                  </span>
                )
              }
              {...(isScreen(item)
                ? { onClick: () => setOpened({ id: item.id, open: true }) }
                : 'onOpen' in item
                  ? { onClick: item.onOpen }
                  : { asChild: true, children: item.link })}
            />
          </li>
        ))}
      </ul>

      <Sheet
        open={opened?.open === true && current !== undefined}
        onOpenChange={(next) => !next && close()}
      >
        {current &&
          (typeof current.content === 'function' ? (
            <EditableDetail
              isMobile={isMobile}
              item={current}
              content={current.content}
              onClose={close}
            />
          ) : (
            <ReadDetail item={current} isMobile={isMobile}>
              {current.content}
            </ReadDetail>
          ))}
      </Sheet>
    </section>
  )
}

/** A panel only read. */
function ReadDetail({
  item,
  isMobile,
  children,
}: {
  item: DetailScreen
  isMobile: boolean
  children: ReactNode
}) {
  return (
    <SheetContent
      side={editorSide(isMobile)}
      className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
    >
      <EditorHeader title={item.label} description={item.description} />
      <SheetScroll className="space-y-4 px-4 pb-6">{children}</SheetScroll>
    </SheetContent>
  )
}

/** A panel whose rows are edited: a half panel, the editor in its place. */
function EditableDetail({
  isMobile,
  ...pages
}: ComponentProps<typeof EditablePages> & { isMobile: boolean }) {
  return (
    <HalfSheetContent isMobile={isMobile}>
      <EditablePages {...pages} />
    </HalfSheetContent>
  )
}

/** Mounted with the panel, so each opening starts on the list. */
function EditablePages({
  item,
  content,
  onClose,
}: {
  item: DetailScreen
  content: (panel: DetailPanel) => ReactNode
  onClose: () => void
}) {
  // Coming back from an editor, the list is where it was.
  const scroll = useRef(0)
  const restore = useCallback((list: HTMLDivElement | null) => {
    if (list) list.scrollTop = scroll.current
  }, [])
  return (
    <PanelPages>
      {(edit) => (
        <>
          <EditorHeader title={item.label} />
          <SheetDescription className="sr-only">
            {item.description}
          </SheetDescription>
          <SheetScroll
            ref={restore}
            onScroll={(event) => {
              scroll.current = event.currentTarget.scrollTop
            }}
            className="space-y-4 px-4 pt-1 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
          >
            {content({ edit, close: onClose })}
          </SheetScroll>
        </>
      )}
    </PanelPages>
  )
}
