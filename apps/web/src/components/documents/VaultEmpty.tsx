import { FILED_KINDS } from '@capi/shared/documents'
import { Button, cn } from '@capi/ui'
import { PlusIcon } from 'lucide-react'
import { useRef } from 'react'
import type { DocumentKind } from '#/api/types.gen'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'
import { DocumentDisc, KIND_LOOK } from './DocumentDisc'

/**
 * The vault open with nothing in it (« B · Dossiers prêts », the owner,
 * 2026-12-18): the folders it will hold, each with a + that files a PDF
 * straight into it, so the empty vault already looks like the full one.
 */
export function VaultEmpty({ onAdd }: { onAdd: (kind: DocumentKind) => void }) {
  return (
    <section aria-label="Coffre vide" className="space-y-3">
      {FILED_KINDS.map((kind, index) => (
        <div key={kind} {...rise(index)}>
          <div className={ROW_LIST}>
            <button
              type="button"
              onClick={() => onAdd(kind)}
              className={cn(ROW_BUTTON, 'flex items-center gap-3 px-3 py-2.5')}
            >
              <DocumentDisc kind={kind} className="size-9" />
              <span className="min-w-0 flex-1 truncate font-medium">
                {KIND_LOOK[kind].many}
              </span>
              <span className="sr-only">: ajouter un PDF</span>
              <span
                aria-hidden
                className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-full"
              >
                <PlusIcon className="size-4" />
              </span>
            </button>
          </div>
        </div>
      ))}
    </section>
  )
}

/**
 * Opens the file picker, remembering the folder whose + was tapped (none
 * for the page's +), so the PDF is filed there.
 */
export function useFolderPick() {
  const input = useRef<HTMLInputElement>(null)
  const kind = useRef<DocumentKind | undefined>(undefined)
  const pick = (folder?: DocumentKind) => {
    kind.current = folder
    input.current?.click()
  }
  return { input, kind, pick }
}

/**
 * The vault's folders rising one after another as it opens (the owner,
 * 2026-12-18: the list should not just pop in after the scan): a short
 * fade and lift, 70 ms apart, nothing under reduced motion.
 */
export function rise(index: number) {
  return {
    className:
      'animate-in fade-in zoom-in-90 slide-in-from-bottom-2 duration-500 ease-out [animation-fill-mode:both] motion-reduce:animate-none',
    style: { animationDelay: `${index * 70}ms` },
    // Right after the vault opens, it flies out of the folder instead.
    'data-fly': true,
  }
}

/** « + Ajouter un PDF », the whole width under the head (the owner). */
export function AddPdfButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      size="lg"
      className="flex-1"
      iconStart={<PlusIcon />}
      onClick={onClick}
    >
      Ajouter un PDF
    </Button>
  )
}
