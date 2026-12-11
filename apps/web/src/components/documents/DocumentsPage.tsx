import { Button, cn, EmptyState, Spinner } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronRightIcon,
  FileUpIcon,
  FolderOpenIcon,
  LockOpenIcon,
  PlusIcon,
  ScanFaceIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import type { AccountDto, DocumentDto, VaultStatusDto } from '#/api/types.gen'
import {
  usePageActionsSlot,
  usePageTitleEndSlot,
} from '#/components/app-shell/page-actions'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { DriveLogo } from '#/components/drive/DriveLogo'
import { useDrivePicker } from '#/components/drive/DrivePicker'
import { dataKeyKeys, dataKeyQuery } from '#/components/data-key/queries'
import { passkeysSupported, protectDataWithPasskey } from '#/lib/passkeys'
import { accountsQuery } from '#/lib/queries'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'
import { YearNavigator } from '#/components/year-review/YearNavigator'
import {
  documentMonth,
  documentYears,
  formatSize,
  MONTH_NAMES,
  yearSections,
} from './document-groups'
import type { DocumentSection } from './document-groups'
import { DocumentDisc, KIND_LOOK } from './DocumentDisc'
import type { DocumentSheetTarget } from './DocumentSheet'
import { DocumentSheet } from './DocumentSheet'
import { VaultClosed } from './VaultClosed'
import {
  afterVaultChanged,
  documentKeys,
  documentsQuery,
  lockVault,
  vaultLockedReason,
  vaultQuery,
} from './queries'

/** « 4:59 » until the vault closes, ticking; refreshes the status at 0. */
function VaultTimer({
  openUntil,
  onClosed,
}: {
  openUntil: string
  onClosed: () => void
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const left = Math.max(0, Math.round((Date.parse(openUntil) - now) / 1000))
  useEffect(() => {
    if (left === 0) onClosed()
  }, [left, onClosed])
  return (
    <span className="tabular-nums">
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </span>
  )
}

/** A folder's name: its account for statements, else the kind's. */
const folderName = (section: DocumentSection, accounts: AccountDto[]) =>
  section.kind === 'bank_statement'
    ? (accounts.find((a) => a.id === section.accountId)?.name ??
      KIND_LOOK.bank_statement.many)
    : KIND_LOOK[section.kind].many

/**
 * The year's folders, one row each (the owner, 2026-12-09: « juste compte
 * courant, et après on voit les différents mois »): an account's
 * statements, the payslips, the receipts, the rest. A folder opens in
 * place under its row, the chevron turned down, and closes the same way
 * (« A · Accordéon », 2026-12-09: no back button).
 */
function FolderList({
  sections,
  accounts,
  openKey,
  onToggle,
  onOpen,
}: {
  sections: DocumentSection[]
  accounts: AccountDto[]
  openKey: string | null
  onToggle: (section: DocumentSection) => void
  onOpen: (doc: DocumentDto) => void
}) {
  return (
    <div className="space-y-3">
      {sections.map((section) => {
        const isOpen = section.key === openKey
        return (
          <div key={section.key}>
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

const SHORT_MONTHS = [
  'janv',
  'févr',
  'mars',
  'avr',
  'mai',
  'juin',
  'juil',
  'août',
  'sept',
  'oct',
  'nov',
  'déc',
] as const

/** A receipt's filing day in Paris: « 20 » and its month's index. */
function filedDay(doc: DocumentDto): { day: string; month: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    day: 'numeric',
    month: 'numeric',
  }).formatToParts(new Date(doc.createdAt))
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? '1'
  return {
    day: String(Number(value('day'))),
    month: Number(value('month')) - 1,
  }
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
  section: DocumentSection
  onOpen: (doc: DocumentDto) => void
}) {
  const tone = KIND_LOOK[section.kind].tone
  return (
    <div className="space-y-1.5 px-2 pt-1 pb-2">
      {section.docs.map((doc) => {
        // A cancellation proof (#948): the day the subscription ended.
        const filed =
          doc.kind === 'receipt'
            ? filedDay(doc)
            : doc.kind === 'cancellation' && doc.periodEnd
              ? {
                  day: String(Number(doc.periodEnd.slice(8, 10))),
                  month: Number(doc.periodEnd.slice(5, 7)) - 1,
                }
              : null
        const month = filed
          ? filed.month
          : Number(documentMonth(doc).slice(5, 7)) - 1
        return (
          <button
            key={doc.id}
            type="button"
            onClick={() => onOpen(doc)}
            className="bg-muted/60 hover:bg-muted active:bg-muted focus-visible:ring-ring/50 flex min-h-11 w-full items-center gap-3 rounded-xl py-1.5 pr-3 pl-1.5 text-left outline-none focus-visible:ring-[3px]"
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

/**
 * Opened with the password because this device's passkey could not open
 * the data key: one tap lets Face ID do it next time (#789). Hidden once
 * every passkey can, or when this browser cannot.
 */
function FaceIdNextTime() {
  const queryClient = useQueryClient()
  const keys = useQuery(dataKeyQuery)
  const [supported, setSupported] = useState(false)
  const [pending, setPending] = useState(false)
  useEffect(() => setSupported(passkeysSupported()), [])
  const data = keys.data
  if (
    !supported ||
    !data?.unlocked ||
    data.passkeysTotal <= data.passkeysProtected
  )
    return null

  async function protect() {
    setPending(true)
    const result = await protectDataWithPasskey()
    setPending(false)
    if (result.status === 'ok') {
      toast.success('Face ID ouvrira le coffre')
    } else if (result.status === 'unsupported') {
      toast.error('Cet appareil ne le permet pas.')
      setSupported(false)
      return
    } else if (result.status === 'error') {
      toast.error(result.message)
    }
    await queryClient.invalidateQueries({ queryKey: dataKeyKeys.all })
  }

  return (
    <Button
      outline
      size="sm"
      className="w-full"
      loading={pending}
      iconStart={<ScanFaceIcon />}
      onClick={() => void protect()}
    >
      Face ID la prochaine fois
    </Button>
  )
}

/**
 * The vault open: the year in the month bar (‹ 2026 ›, the owner's
 * « année par année, avec la barre », 2026-12-09), its documents by kind
 * below as folders (an account, the payslips, the receipts), a folder
 * opening on its months; the space used.
 */
function VaultOpen({ status }: { status: VaultStatusDto }) {
  const queryClient = useQueryClient()
  const documents = useQuery(documentsQuery)
  const accounts = useQuery(accountsQuery)
  const [year, setYear] = useState<number | null>(null)
  const [folderKey, setFolderKey] = useState<string | null>(null)
  const [target, setTarget] = useState<DocumentSheetTarget | null>(null)
  const input = useRef<HTMLInputElement>(null)
  // A PDF from Google Drive too (#898), filed like one from the phone.
  const drive = useDrivePicker({
    driveKey: 'coffre',
    accept: 'pdf',
    onFiles: (files) => {
      const file = files.at(0)
      if (file) setTarget({ mode: 'add', file })
    },
  })

  useEffect(() => {
    if (drive.error) toast.error(drive.error)
  }, [drive.error])

  const closed = () => {
    void afterVaultChanged(queryClient)
  }
  // A list refused (the vault closed meanwhile): show the lock again.
  useEffect(() => {
    if (vaultLockedReason(documents.error)) closed()
  }, [documents.error])

  const lock = useMutation({
    mutationFn: lockVault,
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: documentKeys.list })
      await afterVaultChanged(queryClient)
    },
  })

  const docs = documents.data ?? []
  const years = documentYears(docs)
  const currentYear = Number(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Paris',
      year: 'numeric',
    }).format(new Date()),
  )
  // The latest year with documents until one is chosen.
  const shown = year ?? years.at(0) ?? currentYear
  const sections = yearSections(docs, shown, accounts.data ?? [])
  // The folder opened, kept from one year to the next while it has documents.
  const folder = sections.find((section) => section.key === folderKey)
  const open = (doc: DocumentDto) => setTarget({ mode: 'edit', document: doc })

  // The lock with its countdown and « Ajouter », beside the page's title
  // (the owner, 2026-12-09); in place outside the shell.
  const titleEnd = usePageTitleEndSlot()
  // The time the vault stays open is the page's, not « Ajouter »'s (the
  // owner, 2026-12-09): a pill of its own in the app's header, a tap
  // closing the vault; only a round + beside the title.
  const headerSlot = usePageActionsSlot()
  const timerPill = (
    <Button
      variant="secondary"
      onClick={() => lock.mutate()}
      aria-label="Fermer le coffre"
      iconStart={<LockOpenIcon />}
      className="pointer-coarse:touch-hitbox relative rounded-full font-semibold tabular-nums"
    >
      {status.openUntil && (
        <VaultTimer openUntil={status.openUntil} onClosed={closed} />
      )}
    </Button>
  )
  const vaultBar = (
    <>
      {drive.available && (
        <Button
          variant="secondary"
          iconOnly
          aria-label="Ajouter depuis Google Drive"
          loading={drive.busy}
          onClick={drive.open}
          className="pointer-coarse:touch-hitbox relative size-[40px] min-h-0 rounded-full p-0 [&_svg]:size-[18px]"
        >
          <DriveLogo />
        </Button>
      )}
      <Button
        iconOnly
        aria-label="Ajouter un document"
        onClick={() => input.current?.click()}
        className="pointer-coarse:touch-hitbox relative size-[40px] min-h-0 rounded-full p-0 [&_svg]:size-[18px]"
      >
        <PlusIcon />
      </Button>
      <input
        ref={input}
        type="file"
        accept=".pdf,application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-label="Fichier PDF"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) setTarget({ mode: 'add', file })
        }}
      />
    </>
  )

  return (
    <div className="space-y-4">
      {docs.length > 0 && (
        <YearNavigator
          year={shown}
          max={Math.max(currentYear, years.at(0) ?? currentYear)}
          years={[...years].reverse()}
          onYearChange={setYear}
        />
      )}
      {titleEnd ? createPortal(vaultBar, titleEnd) : vaultBar}
      {headerSlot ? createPortal(timerPill, headerSlot) : timerPill}

      <FaceIdNextTime />
      {drive.sheet}

      {documents.isPending && (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      )}

      {documents.data && docs.length === 0 && (
        <EmptyState
          variant="page"
          icon={<FileUpIcon />}
          tone="var(--chart-1)"
          title="Coffre vide"
          actions={
            <Button
              iconStart={<PlusIcon />}
              onClick={() => input.current?.click()}
            >
              Ajouter un PDF
            </Button>
          }
        />
      )}

      {docs.length > 0 && (
        <>
          {sections.length === 0 ? (
            <EmptyState
              variant="page"
              icon={<FolderOpenIcon />}
              tone="var(--chart-1)"
              title={`Rien en ${shown}`}
            />
          ) : (
            <FolderList
              sections={sections}
              accounts={accounts.data ?? []}
              openKey={folder?.key ?? null}
              onToggle={(section) =>
                setFolderKey(section.key === folder?.key ? null : section.key)
              }
              onOpen={open}
            />
          )}

          <p className="text-muted-foreground text-center text-xs">
            {formatSize(status.usedBytes)} sur {formatSize(status.quotaBytes)}
          </p>
        </>
      )}

      <DocumentSheet
        target={target}
        onOpenChange={(next) => {
          if (!next) setTarget(null)
        }}
      />
    </div>
  )
}

/**
 * « Documents » (#789): the vault of PDFs kept, encrypted with the user's
 * own key. Closed, a lock and « Ouvrir » (a fresh sign-in, then 5 minutes
 * for this session); open, the year in the month bar and its documents
 * by kind.
 */
export function DocumentsPage({ email }: { email: string }) {
  const vault = useQuery(vaultQuery)
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Documents" />
      {vault.isPending && (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      )}
      {vault.data &&
        (vault.data.open ? (
          <VaultOpen status={vault.data} />
        ) : (
          <VaultClosed status={vault.data} email={email} />
        ))}
    </div>
  )
}
