import {
  buildQueue,
  IMPORT_MAX_BYTES,
  isPdfFile,
  isPhotoFile,
  isStatementFile,
} from '@capi/shared/import-queue'
import type { DroppedFile } from '@capi/shared/import-queue'
import { Button } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { FileUpIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import type { DragEvent, ReactNode } from 'react'
import type { AccountDto } from '#/api'
import { BankGuideSheet } from '#/components/bank-guide'
import { DriveLogo, useDrivePicker } from '#/components/drive'
import { ROUTES } from '#/lib/routes'
import { importsQuery } from './api'
import { GuideLink } from './GuideLink'
import { startSteps } from './import-run'

const ACCEPT =
  '.csv,text/csv,text/comma-separated-values,application/vnd.ms-excel,.pdf,application/pdf'

/**
 * Several files, or a PDF: where each one goes is asked first (#1647);
 * `picked`: the account they were added to.
 */
export type OnDocuments = (files: File[], picked: string | null) => void

/** A bank export alone can only be a statement; anything else is refused. */
function look(file: File): DroppedFile<File> {
  if (!isStatementFile(file)) return { file, error: 'Ni CSV ni PDF.' }
  if (file.size > IMPORT_MAX_BYTES) return { file, error: 'Plus de 5 Mo.' }
  return { file, csv: true }
}

/**
 * The files chosen, dropped, sent by Drive or given to the assistant
 * (#1676), each to where it is read.
 */
export function useTakeFiles(
  accounts: readonly AccountDto[],
  onDocuments: OnDocuments,
) {
  const history = useQuery(importsQuery)
  const navigate = useNavigate()
  return (files: File[], picked: string | null) => {
    const [only] = files
    if (files.length === 0) return
    if (files.length > 1 || isPdfFile(only) || isPhotoFile(only))
      return onDocuments(files, picked)
    const items = buildQueue([look(only)], {
      accounts,
      imports: history.data ?? [],
      picked,
      // The only account there is; else « Quel compte ? » is asked.
      fallback: accounts.length === 1 ? accounts[0].id : '',
    })
    // Alone, it is read on Relevés itself.
    const several = startSteps(items)
    void navigate({ to: several ? ROUTES.importNext : ROUTES.import })
  }
}

/** Files dropped anywhere on the page; `over` while they are above it. */
function useDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false)
  return {
    over,
    drop: {
      onDragOver: (event: DragEvent) => {
        event.preventDefault()
        setOver(true)
      },
      onDragLeave: (event: DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setOver(false)
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault()
        setOver(false)
        onFiles([...event.dataTransfer.files])
      },
    },
  }
}

/**
 * « Ajouter un relevé » (#1650, the app's `AddFiles`): the file picker at
 * once, from the page's key or an account's card; on a computer, dropped
 * anywhere on the page; from Google Drive where the server has it. `place`
 * holds the picker and the bank's guide, `link` opens that guide, `foot` is
 * the page's main key, above the tab bar while the page scrolls.
 */
export function useAddFiles({
  accounts,
  accountId = null,
  onDocuments,
}: {
  /** The accounts that take an import. */
  accounts: readonly AccountDto[]
  /** The account of the page, or the one it was opened from. */
  accountId?: string | null
  onDocuments: OnDocuments
}): {
  add: (accountId?: string) => void
  /** A file is dragged over the page. */
  over: boolean
  drop: ReturnType<typeof useDrop>['drop']
  place: ReactNode
  link: ReactNode
  foot: ReactNode
} {
  const take = useTakeFiles(accounts, onDocuments)
  const input = useRef<HTMLInputElement>(null)
  const goesTo = useRef<string | null>(accountId)
  const { over, drop } = useDrop((files) => take(files, accountId))
  const [guided, setGuided] = useState(false)
  const drive = useDrivePicker({
    driveKey: 'import',
    accept: 'releve',
    multiple: true,
    onFiles: (files) => take(files, accountId),
  })
  const add = (to: string | null = accountId) => {
    goesTo.current = to
    input.current?.click()
  }
  /** The account the file goes to, when there is no doubt: its bank's guide. */
  const account =
    accounts.find(({ id }) => id === accountId) ??
    (accounts.length === 1 ? accounts[0] : undefined)
  return {
    add,
    over,
    drop,
    place: (
      <>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label="Fichier CSV ou PDF"
          onChange={(event) => {
            take([...(event.target.files ?? [])], goesTo.current)
            event.target.value = ''
          }}
        />
        <BankGuideSheet
          open={guided}
          bankName={account?.institution}
          onClose={() => setGuided(false)}
          onDrop={() => add()}
          onFiles={(files) => take(files, accountId)}
        />
        {drive.sheet}
      </>
    ),
    link: <Found error={drive.error} onOpen={() => setGuided(true)} />,
    foot: (
      <AddFoot
        over={over}
        busy={drive.busy}
        onAdd={() => add()}
        onDrive={drive.available ? drive.open : undefined}
      />
    ),
  }
}

/** Where to find the file at the bank, and why Drive sent none. */
function Found({
  error,
  onOpen,
}: {
  error: string | null | undefined
  onOpen: () => void
}) {
  return (
    <div>
      <GuideLink onOpen={onOpen} />
      {error && (
        <p role="alert" className="text-destructive text-center text-sm">
          {error}
        </p>
      )}
    </div>
  )
}

/** The page's key, its rows fading away under it. */
function AddFoot({
  over,
  busy,
  onAdd,
  onDrive,
}: {
  /** A file is dragged over the page. */
  over: boolean
  busy: boolean
  onAdd: () => void
  onDrive?: () => void
}) {
  return (
    <div className="sticky bottom-[calc(1rem+var(--page-safe-bottom,env(safe-area-inset-bottom)))] z-10 mt-auto flex gap-2.5">
      <span
        aria-hidden
        className="via-background pointer-events-none absolute inset-x-0 -top-6 h-[calc(200%+6rem)] bg-linear-to-b from-transparent via-20% to-background"
      />
      <Button
        className="relative min-h-[54px] flex-1 rounded-full font-semibold"
        loading={busy}
        onClick={onAdd}
      >
        <FileUpIcon aria-hidden />
        {over ? 'Déposer ici' : 'Ajouter un relevé'}
      </Button>
      {onDrive && (
        <button
          type="button"
          aria-label="Ajouter depuis Google Drive"
          disabled={busy}
          onClick={onDrive}
          className="card-surface focus-visible:ring-ring/50 relative grid size-[54px] shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px]"
        >
          <DriveLogo className="size-6" />
        </button>
      )}
    </div>
  )
}
