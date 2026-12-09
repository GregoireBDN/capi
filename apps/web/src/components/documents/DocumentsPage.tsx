import { Button, cn, EmptyState, Spinner } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  FileUpIcon,
  FolderOpenIcon,
  LockOpenIcon,
  PlusIcon,
  ScanFaceIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { AccountDto, DocumentDto, VaultStatusDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell/PageHeader'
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

/** « 2 déc. »: the day a receipt was filed, in Paris. */
const filedOn = (doc: DocumentDto) =>
  new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    day: 'numeric',
    month: 'short',
  }).format(new Date(doc.createdAt))

/** « Mai »: the month a document belongs to, in full. */
const monthName = (doc: DocumentDto) => {
  const name = MONTH_NAMES[Number(documentMonth(doc).slice(5, 7)) - 1]
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/**
 * A part of the year: an account's statements and the payslips by month,
 * a receipt by its name and the day it was filed (#889), the rest by name.
 */
function YearSection({
  section,
  accounts,
  onOpen,
}: {
  section: DocumentSection
  accounts: AccountDto[]
  onOpen: (doc: DocumentDto) => void
}) {
  const { kind, docs } = section
  const title =
    kind === 'bank_statement'
      ? (accounts.find((a) => a.id === section.accountId)?.name ??
        KIND_LOOK.bank_statement.many)
      : KIND_LOOK[kind].many
  const label = (doc: DocumentDto): { name: string; line?: string } => {
    if (kind === 'bank_statement' || kind === 'payslip')
      return { name: monthName(doc) }
    if (kind === 'receipt')
      return { name: doc.title || KIND_LOOK.receipt.one, line: filedOn(doc) }
    return { name: doc.title || KIND_LOOK.other.one, line: monthName(doc) }
  }
  return (
    <section aria-label={title} className="space-y-2">
      <div className="flex items-center gap-2 px-1">
        <DocumentDisc kind={kind} className="size-7" />
        <p className="min-w-0 flex-1 truncate font-semibold">{title}</p>
        <span className="text-muted-foreground text-sm tabular-nums">
          {docs.length}
        </span>
      </div>
      <div className={ROW_LIST}>
        {docs.map((doc) => {
          const { name, line } = label(doc)
          return (
            <button
              key={doc.id}
              type="button"
              onClick={() => onOpen(doc)}
              className={cn(ROW_BUTTON, 'flex items-center gap-3 px-3 py-2.5')}
            >
              <span className="min-w-0 flex-1 truncate font-medium">
                {name}
              </span>
              {line && (
                <span className="text-muted-foreground max-w-[45%] shrink-0 truncate text-sm tabular-nums">
                  {line}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </section>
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
 * below, the space used.
 */
function VaultOpen({ status }: { status: VaultStatusDto }) {
  const queryClient = useQueryClient()
  const documents = useQuery(documentsQuery)
  const accounts = useQuery(accountsQuery)
  const [year, setYear] = useState<number | null>(null)
  const [target, setTarget] = useState<DocumentSheetTarget | null>(null)
  const input = useRef<HTMLInputElement>(null)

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
  const open = (doc: DocumentDto) => setTarget({ mode: 'edit', document: doc })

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
      <div className="flex items-center justify-between gap-2">
        <Button
          ghost
          size="sm"
          onClick={() => lock.mutate()}
          aria-label="Fermer le coffre"
          className="text-muted-foreground"
          iconStart={<LockOpenIcon />}
        >
          {status.openUntil && (
            <VaultTimer openUntil={status.openUntil} onClosed={closed} />
          )}
        </Button>
        <Button
          outline
          size="sm"
          iconStart={<PlusIcon />}
          onClick={() => input.current?.click()}
        >
          Ajouter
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
      </div>

      <FaceIdNextTime />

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
            <div className="space-y-5">
              {sections.map((section) => (
                <YearSection
                  key={section.key}
                  section={section}
                  accounts={accounts.data ?? []}
                  onOpen={open}
                />
              ))}
            </div>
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
