import {
  cn,
  IconDisc,
  ItemRow,
  Sheet,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  SheetScroll,
} from '#/components/sheets'
import { SectionTitle } from '#/components/shared'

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
  /** The screen's body. */
  content: ReactNode
}

/** A row that goes to a page which already shows it all (#1277). */
interface DetailLink extends DetailRow {
  /** The router link, without children. */
  link: ReactElement
}

/** What an account has that is read now and then (#447). */
export type AccountDetail = DetailScreen | DetailLink

const isScreen = (item: AccountDetail): item is DetailScreen =>
  'content' in item

/**
 * « Plus d’informations » (#447, the owner's « C. Lignes comme Réglages »):
 * the panels of an account read now and then, as rows at the end of its
 * page (its badge, the name, what it holds in a few words under it, ›; like
 * the wallet's keys, #294), each going to its page (`link`) or opening its own
 * screen: the whole screen on a phone, a centred window elsewhere (#385,
 * #394). The page itself keeps what is read every time. Absent items
 * (`false`, `null`) are left out; with none, nothing shows.
 */
export function AccountDetails({
  items,
}: {
  items: (AccountDetail | false | null | undefined)[]
}) {
  const isMobile = useIsMobile()
  // The last row opened stays while its screen closes (no empty frame).
  const [opened, setOpened] = useState<{ id: string; open: boolean } | null>(
    null,
  )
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
                  className={
                    item.warning
                      ? 'bg-warning/15 text-warning-foreground dark:text-warning'
                      : undefined
                  }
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
                : { asChild: true, children: item.link })}
            />
          </li>
        ))}
      </ul>

      <Sheet
        open={opened?.open === true && current !== undefined}
        onOpenChange={(next) =>
          !next && setOpened((was) => was && { ...was, open: false })
        }
      >
        <SheetContent
          side={editorSide(isMobile)}
          className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
        >
          {current && (
            <>
              <EditorHeader
                title={current.label}
                description={current.description}
              />
              <SheetScroll className="space-y-4 px-4 pb-6">
                {current.content}
              </SheetScroll>
            </>
          )}
        </SheetContent>
      </Sheet>
    </section>
  )
}
