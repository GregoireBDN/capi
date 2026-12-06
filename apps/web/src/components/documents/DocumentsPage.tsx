import { Button, cn, EmptyState, Spinner } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FileUpIcon,
  LockIcon,
  LockOpenIcon,
  PlusIcon,
  ScanFaceIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { DocumentDto, VaultStatusDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { ReauthSheet } from '#/components/auth/ReauthSheet'
import { dataKeyKeys, dataKeyQuery } from '#/components/data-key/queries'
import { passkeysSupported, protectDataWithPasskey } from '#/lib/passkeys'
import { accountsQuery } from '#/lib/queries'
import { needsReauth } from '#/lib/reauth'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'
import type { DocumentGroup } from './document-groups'
import {
  documentYears,
  formatSize,
  groupDocuments,
  MONTH_INITIALS,
  MONTH_NAMES,
} from './document-groups'
import { DocumentDisc, KIND_LOOK } from './DocumentDisc'
import type { DocumentSheetTarget } from './DocumentSheet'
import { DocumentSheet } from './DocumentSheet'
import {
  afterVaultChanged,
  documentErrorMessage,
  documentKeys,
  documentsQuery,
  lockVault,
  unlockVault,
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

/** The year's twelve months, a disc each, filled when a document is there. */
function YearDots({
  group,
  year,
  onOpen,
}: {
  group: DocumentGroup
  year: number
  onOpen: (docs: DocumentDto[]) => void
}) {
  const tone = KIND_LOOK[group.kind].tone
  return (
    <div className="grid grid-cols-12 gap-1">
      {group.months.map((docs, index) => {
        const label = `${MONTH_NAMES[index]} ${year}`
        return docs.length > 0 ? (
          <button
            key={index}
            type="button"
            aria-label={`${group.name}, ${label}`}
            onClick={() => onOpen(docs)}
            className="focus-visible:ring-ring/85 pointer-coarse:touch-hitbox flex aspect-square items-center justify-center rounded-full text-[0.6rem] font-semibold text-white outline-none focus-visible:ring-3 active:scale-95"
            style={{ background: tone }}
          >
            {MONTH_INITIALS[index]}
          </button>
        ) : (
          <span
            key={index}
            aria-label={`${label} : rien`}
            className="bg-muted-foreground/12 text-muted-foreground flex aspect-square items-center justify-center rounded-full text-[0.6rem] font-medium"
          >
            {MONTH_INITIALS[index]}
          </span>
        )
      })}
    </div>
  )
}

/** One row of a list: the kind's disc, the name, one short line. */
function DocumentRow({
  doc,
  line,
  onOpen,
}: {
  doc: DocumentDto
  line: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(ROW_BUTTON, 'flex items-center gap-3 px-2 py-2')}
    >
      <DocumentDisc kind={doc.kind} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">
          {doc.title || 'Document'}
        </span>
        <span className="text-muted-foreground block truncate text-sm">
          {line}
        </span>
      </span>
    </button>
  )
}

/**
 * The vault closed: a lock and « Ouvrir », nothing else to understand. A
 * sign-in too old asks Face ID or the password; a session that does not
 * hold the data key (#789: signed in with a passkey that cannot open it)
 * asks the password here, never a detour through Réglages › Sécurité.
 */
function VaultClosed({
  status,
  email,
}: {
  status: VaultStatusDto
  email: string
}) {
  const queryClient = useQueryClient()
  const [ask, setAsk] = useState<'reauth' | 'password' | null>(null)
  const unlock = useMutation({
    mutationFn: unlockVault,
    onSuccess: async () => {
      setAsk(null)
      await queryClient.invalidateQueries({ queryKey: dataKeyKeys.all })
      await afterVaultChanged(queryClient)
    },
    onError: (error) => {
      const reason = vaultLockedReason(error)
      if (reason === 'key' || reason === 'no-key') {
        // Still locked right after the password: say so, never loop.
        if (ask === 'password') {
          setAsk(null)
          toast.error('Le coffre ne s’est pas ouvert. Réessayez.')
        } else setAsk('password')
      } else if (needsReauth(error)) setAsk('reauth')
      else toast.error(documentErrorMessage(error))
    },
  })

  return (
    <>
      <EmptyState
        variant="page"
        icon={<LockIcon />}
        tone="var(--chart-1)"
        title="Coffre fermé"
        description={
          status.count > 0
            ? `${status.count} document${status.count > 1 ? 's' : ''} · ${formatSize(status.usedBytes)}`
            : undefined
        }
        actions={
          <Button
            iconStart={unlock.isPending ? <Spinner /> : <ScanFaceIcon />}
            disabled={unlock.isPending}
            onClick={() =>
              status.keyUnlocked ? unlock.mutate() : setAsk('password')
            }
          >
            Ouvrir
          </Button>
        }
      />
      <ReauthSheet
        open={ask !== null}
        onOpenChange={(next) => {
          if (!next) setAsk(null)
        }}
        email={email}
        purpose="ouvrir le coffre"
        title="Ouvrir le coffre"
        description={
          ask === 'password'
            ? 'Votre mot de passe, une fois sur cet appareil.'
            : 'Face ID ou mot de passe.'
        }
        passwordOnly={ask === 'password'}
        onContinue={() => unlock.mutate()}
      />
    </>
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

/** The vault open: the year's cards, the other documents, the space used. */
function VaultOpen({ status }: { status: VaultStatusDto }) {
  const queryClient = useQueryClient()
  const documents = useQuery(documentsQuery)
  const accounts = useQuery(accountsQuery)
  const [year, setYear] = useState<number | null>(null)
  const [target, setTarget] = useState<DocumentSheetTarget | null>(null)
  const [choice, setChoice] = useState<DocumentDto[] | null>(null)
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
  const shown: number | null =
    year !== null && years.includes(year) ? year : (years.at(0) ?? null)
  const { groups, others } =
    shown !== null
      ? groupDocuments(docs, shown, accounts.data ?? [])
      : { groups: [], others: [] }
  const index = shown !== null ? years.indexOf(shown) : -1

  const open = (list: DocumentDto[]) => {
    if (list.length === 1) setTarget({ mode: 'edit', document: list[0] })
    else setChoice(list)
  }

  return (
    <div className="space-y-4">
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

      {shown !== null && (
        <>
          <div className="flex items-center gap-1">
            {years.length > 1 && (
              <Button
                ghost
                iconOnly
                size="sm"
                aria-label="Année précédente"
                disabled={index === years.length - 1}
                onClick={() => setYear(years[index + 1])}
              >
                <ChevronLeftIcon />
              </Button>
            )}
            <h2 className="px-1 text-lg font-semibold tabular-nums">{shown}</h2>
            {years.length > 1 && (
              <Button
                ghost
                iconOnly
                size="sm"
                aria-label="Année suivante"
                disabled={index === 0}
                onClick={() => setYear(years[index - 1])}
              >
                <ChevronRightIcon />
              </Button>
            )}
          </div>

          {groups.map((group) => (
            <section
              key={group.key}
              aria-label={group.name}
              className="glass-card rounded-card space-y-3 p-4"
            >
              <div className="flex items-center gap-3">
                <DocumentDisc kind={group.kind} className="size-9" />
                <span className="min-w-0 flex-1 truncate font-medium">
                  {group.name}
                </span>
                <span className="text-muted-foreground text-sm tabular-nums">
                  {group.count}
                </span>
              </div>
              <YearDots group={group} year={shown} onOpen={open} />
            </section>
          ))}

          {others.length > 0 && (
            <div className={ROW_LIST} aria-label={KIND_LOOK.other.many}>
              {others.map((doc) => (
                <DocumentRow
                  key={doc.id}
                  doc={doc}
                  line={KIND_LOOK.other.one}
                  onOpen={() => setTarget({ mode: 'edit', document: doc })}
                />
              ))}
            </div>
          )}

          <p className="text-muted-foreground text-center text-xs">
            {formatSize(status.usedBytes)} sur {formatSize(status.quotaBytes)}
          </p>
        </>
      )}

      {choice && (
        <div className={ROW_LIST} aria-label="Ce mois-là">
          {choice.map((doc) => (
            <DocumentRow
              key={doc.id}
              doc={doc}
              line={formatSize(doc.sizeBytes)}
              onOpen={() => {
                setChoice(null)
                setTarget({ mode: 'edit', document: doc })
              }}
            />
          ))}
        </div>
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
 * for this session); open, one card per account and the payslips, the
 * year's months as discs.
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
