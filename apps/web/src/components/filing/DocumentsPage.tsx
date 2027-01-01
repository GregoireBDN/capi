import { QUESTIONS } from '@capi/shared/questions'
import { fileTitle } from '@capi/shared/file-title'
import {
  DOCUMENT_ACCEPT,
  isPdfFile,
  isPhotoFile,
} from '@capi/shared/import-queue'
import { Button, cn, ConfirmDialog } from '@capi/ui'
import { useNavigate } from '@tanstack/react-router'
import { InboxIcon, PlusIcon, XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { DragEvent } from 'react'
import { PageHeader, PageTile } from '#/components/app-shell'
import { ROUTES } from '#/lib/routes'
import { DocumentThumb } from './DocumentThumb'
import {
  addDocuments,
  dropDocument,
  dropDocuments,
  showDocument,
  useFilingRun,
} from './filing-run'
import type { Added } from './filing-run'

/**
 * « Documents importés » (#1647, the app's #1640; the owner, 2026-12-29: « je
 * vois la liste des documents importés »): the files added together. No way
 * back, and no tab bar on a phone: add, continue or cancel.
 */
export function DocumentsPage() {
  const navigate = useNavigate()
  const { documents } = useFilingRun()
  const [asking, setAsking] = useState(false)
  const [over, setOver] = useState(false)
  const empty = documents.length === 0
  // The last one removed, the import cancelled or the page reloaded.
  useEffect(() => {
    if (empty) void navigate({ to: ROUTES.import, replace: true })
  }, [empty, navigate])
  if (empty) return null
  const add = (files: FileList | null) => {
    if (files?.length) addDocuments([...files])
  }
  const drop = {
    onDragOver: (event: DragEvent) => {
      event.preventDefault()
      setOver(true)
    },
    onDragLeave: () => setOver(false),
    onDrop: (event: DragEvent) => {
      event.preventDefault()
      setOver(false)
      add(event.dataTransfer.files)
    },
  }
  return (
    <div
      {...drop}
      className="flex flex-col gap-6 max-md:min-h-[calc(100svh-5rem)]"
    >
      <PageHeader
        title="Documents importés"
        leading={<PageTile icon={<InboxIcon />} />}
      />
      <div className="space-y-[11px]">
        <ul aria-label="Documents" className="space-y-[11px]">
          {documents.map((each) => (
            <DocumentCard key={each.key} added={each} />
          ))}
        </ul>
        <AddKey over={over} onFiles={add} />
      </div>
      <div className="flex flex-col gap-2.5 max-md:mt-auto">
        <Button
          size="lg"
          fullWidth
          onClick={() => {
            showDocument(0)
            void navigate({ to: ROUTES.importFiling })
          }}
        >
          Continuer
        </Button>
        <Button
          size="lg"
          fullWidth
          variant="secondary"
          onClick={() => setAsking(true)}
        >
          Annuler l’import
        </Button>
      </div>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        question={QUESTIONS.dropDocuments(documents.length)}
        onConfirm={dropDocuments}
      />
    </div>
  )
}

function DocumentCard({ added: { key, file } }: { added: Added }) {
  const photo = isPhotoFile(file)
  const name = fileTitle(file.name, photo ? 'Photo' : 'Document')
  const kind = photo ? 'Photo' : isPdfFile(file) ? 'PDF' : 'CSV'
  return (
    <li className="card-surface rounded-card flex items-center gap-3.5 py-[11px] pr-2 pl-3.5">
      <DocumentThumb file={file} />
      <div className="min-w-0 flex-1">
        <p
          data-secret
          className="line-clamp-2 font-semibold max-[360px]:text-[17px] max-[360px]:leading-snug wrap-anywhere"
        >
          {name}
        </p>
        {kind !== name && (
          <p className="text-muted-foreground text-sm">{kind}</p>
        )}
      </div>
      <Button
        iconOnly
        ghost
        variant="secondary"
        className="touch-hitbox"
        aria-label={`Retirer ${name}`}
        onClick={() => dropDocument(key)}
      >
        <XIcon />
      </Button>
    </li>
  )
}

/** « Ajouter », or dropped anywhere on the page. */
function AddKey({
  over,
  onFiles,
}: {
  over: boolean
  onFiles: (files: FileList | null) => void
}) {
  return (
    <label
      className={cn(
        'text-primary border-primary/50 flex min-h-[56px] cursor-pointer items-center justify-center gap-2 rounded-full border-2 border-dashed font-semibold transition-colors',
        'focus-within:ring-ring/50 focus-within:ring-[3px]',
        over && 'bg-primary/10 border-primary',
      )}
    >
      <PlusIcon aria-hidden className="size-[20px]" strokeWidth={2.4} />
      Ajouter
      <input
        type="file"
        multiple
        accept={DOCUMENT_ACCEPT}
        className="sr-only"
        aria-label="Ajouter un document"
        onChange={(event) => {
          onFiles(event.target.files)
          event.target.value = ''
        }}
      />
    </label>
  )
}
