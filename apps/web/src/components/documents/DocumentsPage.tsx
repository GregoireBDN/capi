import { formatSize, shownYear, yearSections } from '@capi/shared/documents'
import { Button, EmptyState } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FolderOpenIcon, LockOpenIcon, ScanFaceIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { toast } from '#/lib/toast'
import type { DocumentDto, VaultStatusDto } from '#/api/types.gen'
import { usePageActionsSlot } from '#/components/app-shell'
import { DriveLogo, useDrivePicker } from '#/components/drive'
import { dataKeyKeys, dataKeyQuery } from '#/components/data-key'
import { passkeysSupported, protectDataWithPasskey } from '#/lib/passkeys'
import { accountsQuery } from '#/lib/queries'
import { DocumentsSkeleton } from './DocumentsSkeleton'
import type { DocumentSheetTarget } from './DocumentSheet'
import { DocumentSheet } from './DocumentSheet'
import { DocumentsHead } from './DocumentsHead'
import { FolderList } from './FolderList'
import { VaultClosed } from './VaultClosed'
import { useVaultArrival } from './VaultArrival'
import { VaultTimer } from './VaultTimer'
import { AddPdfButton, useFolderPick, VaultEmpty } from './VaultEmpty'
import {
  afterVaultChanged,
  documentKeys,
  documentsQuery,
  lockVault,
  vaultLockedReason,
  vaultQuery,
} from './queries'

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
      toast.success('Cet appareil ouvrira le coffre')
    } else if (result.status === 'unsupported') {
      toast.error('Cet appareil ne le permet pas')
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
      Sans mot de passe la prochaine fois
    </Button>
  )
}

/** The document an answer of Capi leads to (#1713), its panel opened. */
interface AskedDocument {
  asked?: string
  onAskedClosed: () => void
}

/**
 * The vault open: the year in the month bar (‹ 2026 ›, the owner's
 * « année par année, avec la barre », 2026-12-09), its documents by kind
 * below as folders (an account, the payslips, the receipts), a folder
 * opening on its months; the space used.
 */
function VaultOpen({
  status,
  year,
  asked,
  onAskedClosed,
}: {
  status: VaultStatusDto
  year: number | null
} & AskedDocument) {
  const queryClient = useQueryClient()
  const documents = useQuery(documentsQuery)
  const accounts = useQuery(accountsQuery)
  const [folderKey, setFolderKey] = useState<string | null>(null)
  const [target, setTarget] = useState<DocumentSheetTarget | null>(null)
  const { input, ...adding } = useFolderPick()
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

  const arrival = useVaultArrival()

  const docs = documents.data ?? []
  const named = docs.find((doc) => doc.id === asked)
  const shown = shownYear(docs, year)
  const sections = yearSections(docs, shown, accounts.data ?? [])
  // The folder opened, kept from one year to the next while it has documents.
  const folder = sections.find((section) => section.key === folderKey)
  const open = (doc: DocumentDto) => setTarget({ mode: 'edit', document: doc })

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
  // « Ajouter » under the head, the year's ‹ › at the title's end (the
  // owner, 2026-12-18).
  const vaultBar = (
    <>
      <AddPdfButton onClick={() => adding.pick()} />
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
          if (file) setTarget({ mode: 'add', file, kind: adding.kind.current })
        }}
      />
    </>
  )

  return (
    <div ref={arrival.root} className="relative space-y-4">
      {arrival.ghost}
      <div data-fly className="flex items-center gap-2">
        {vaultBar}
      </div>
      {headerSlot ? createPortal(timerPill, headerSlot) : timerPill}

      <FaceIdNextTime />
      {drive.sheet}

      {documents.isPending && <DocumentsSkeleton />}

      {documents.data && docs.length === 0 && (
        <VaultEmpty onAdd={adding.pick} />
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

          <p data-fly className="text-muted-foreground text-center text-xs">
            {formatSize(status.usedBytes)} sur {formatSize(status.quotaBytes)}
          </p>
        </>
      )}

      <DocumentSheet
        target={target ?? (named ? { mode: 'edit', document: named } : null)}
        onOpenChange={(next) => {
          if (next) return
          setTarget(null)
          if (asked) onAskedClosed()
        }}
      />
    </div>
  )
}

/**
 * « Documents » (#789): the vault of PDFs kept, encrypted with the user's
 * own key. Closed, a folder and its key (a fresh sign-in, then 5 minutes
 * for this session); open, the year in the month bar and its documents
 * by kind.
 */
export function DocumentsPage({
  email,
  ...askedDocument
}: { email: string } & AskedDocument) {
  const vault = useQuery(vaultQuery)
  const [year, setYear] = useState<number | null>(null)
  return (
    <div className="space-y-4">
      <DocumentsHead
        open={vault.data?.open === true}
        year={year}
        onYearChange={setYear}
      />
      {vault.isPending && <DocumentsSkeleton />}
      {vault.data &&
        (vault.data.open ? (
          <VaultOpen status={vault.data} year={year} {...askedDocument} />
        ) : (
          <VaultClosed status={vault.data} email={email} />
        ))}
    </div>
  )
}
