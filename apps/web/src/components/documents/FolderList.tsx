import {
  fileTile,
  folderName,
  MONTH_NAMES,
  SHORT_MONTHS,
} from '@capi/shared/documents'
import type { DocumentSection } from '@capi/shared/documents'
import { cn } from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import type { AccountDto, DocumentDto } from '#/api/types.gen'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'
import { DocumentDisc, KIND_LOOK } from './DocumentDisc'
import { rise } from './VaultEmpty'

/**
 * The year's folders, one row each (the owner, 2026-12-09: « juste compte
 * courant, et après on voit les différents mois »): an account's
 * statements, the payslips, the receipts, the rest. A folder opens in
 * place under its row, the chevron turned down, and closes the same way
 * (« A · Accordéon », 2026-12-09: no back button).
 */
export function FolderList({
  sections,
  accounts,
  openKey,
  onToggle,
  onOpen,
}: {
  sections: DocumentSection<DocumentDto>[]
  accounts: AccountDto[]
  openKey: string | null
  onToggle: (section: DocumentSection<DocumentDto>) => void
  onOpen: (doc: DocumentDto) => void
}) {
  return (
    <div className="space-y-3">
      {sections.map((section, index) => {
        const isOpen = section.key === openKey
        return (
          <div key={section.key} {...rise(index)}>
            <div className={ROW_LIST}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => onToggle(section)}
                className={cn(
                  ROW_BUTTON,
                  'flex items-center gap-3 px-3 py-2.5',
                )}
              >
                <DocumentDisc kind={section.kind} className="size-9" />
                <span className="min-w-0 flex-1 truncate font-medium">
                  {folderName(section, accounts)}
                </span>
                <span className="text-muted-foreground text-sm tabular-nums">
                  {section.docs.length}
                </span>
                <ChevronRightIcon
                  aria-hidden
                  className={cn(
                    'text-muted-foreground size-4 shrink-0 transition-transform motion-reduce:transition-none',
                    isOpen && 'rotate-90',
                  )}
                />
              </button>
              {isOpen && <FolderFiles section={section} onOpen={onOpen} />}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/**
 * An open folder's files, inside its own card (« une liste à l'intérieur
 * du panel »), newest first, each a button (« C · Mois sur le bouton », the
 * owner, 2026-12-09): a tile in the kind's colour with the month (a
 * receipt: its day and month), the name, ›.
 */
function FolderFiles({
  section,
  onOpen,
}: {
  section: DocumentSection<DocumentDto>
  onOpen: (doc: DocumentDto) => void
}) {
  const tone = KIND_LOOK[section.kind].tone
  return (
    <div className="space-y-1.5 px-2 pt-1 pb-2">
      {section.docs.map((doc) => {
        const { day, month } = fileTile(doc)
        const filed = day === null ? null : { day }
        return (
          <button
            key={doc.id}
            type="button"
            onClick={() => onOpen(doc)}
            className="hover:bg-muted/60 active:bg-muted focus-visible:ring-ring/50 flex min-h-11 w-full items-center gap-3 rounded-xl py-1.5 pr-3 pl-1.5 text-left outline-none focus-visible:ring-[3px]"
          >
            <span
              aria-hidden
              className="flex size-10 shrink-0 flex-col items-center justify-center rounded-lg leading-none font-bold uppercase"
              style={{
                background: `color-mix(in oklab, ${tone} 18%, transparent)`,
                color: tone,
              }}
            >
              {filed ? (
                <>
                  <span className="text-sm tabular-nums">{filed.day}</span>
                  <span className="text-[0.55rem]">{SHORT_MONTHS[month]}</span>
                </>
              ) : (
                <span className="text-[0.65rem]">{SHORT_MONTHS[month]}</span>
              )}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              <span className="sr-only">
                {filed ? `${filed.day} ` : ''}
                {MONTH_NAMES[month]},{' '}
              </span>
              {doc.title || KIND_LOOK[doc.kind].one}
            </span>
            <ChevronRightIcon
              aria-hidden
              className="text-muted-foreground size-4 shrink-0"
            />
          </button>
        )
      })}
    </div>
  )
}
