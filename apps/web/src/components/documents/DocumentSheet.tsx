import {
  ConfirmDialog,
  SETTING_GROUP_CLASS,
  SettingDisc,
  SettingRow,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarIcon,
  CheckIcon,
  EyeIcon,
  LandmarkIcon,
  Trash2Icon,
} from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from '#/lib/toast'
import type { AccountDto, DocumentDto, DocumentKind } from '#/api/types.gen'
import { MonthPickerPanel } from '#/components/month'
import {
  FieldLine,
  HalfFormSheet,
  SheetScroll,
  WHOLE_VALUE,
} from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'
import { formatMonth } from '@capi/shared/calendar'
import { accountsQuery } from '#/lib/queries'
import {
  documentMonth,
  documentPlace,
  FILED_KINDS,
} from '@capi/shared/documents'
import { DocumentDisc, KIND_LOOK } from './DocumentDisc'
import { PdfViewer } from './PdfViewer'
import { ReceiptViewer } from './Receipt'
import {
  afterVaultChanged,
  documentErrorMessage,
  documentFileUrl,
  documentKeys,
  fileDocument,
  removeDocument,
  updateDocument,
} from './queries'

const TITLE_MAX = 120

export type DocumentSheetTarget =
  | { mode: 'add'; file: File; kind?: DocumentKind }
  | { mode: 'edit'; document: DocumentDto }

/** « Relevé novembre.pdf » → « Relevé novembre ». */
function titleOf(file: File): string {
  return file.name.replace(/\.pdf$/i, '').slice(0, TITLE_MAX) || 'Document'
}

const thisMonth = () =>
  new Intl.DateTimeFormat('fr-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date())

/**
 * A document of the vault (#789): filing a new PDF, or renaming, moving
 * (kind, account, month) and deleting one, with « Ouvrir » to read it.
 */
export function DocumentSheet({
  target,
  onOpenChange,
}: {
  target: DocumentSheetTarget | null
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const id = useId()
  const accounts = useQuery(accountsQuery)
  const bankAccounts = (accounts.data ?? []).filter(
    (a) =>
      (a.type === 'checking' || a.type === 'savings') && a.archivedAt === null,
  )
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<DocumentKind>('bank_statement')
  const [accountId, setAccountId] = useState('')
  const [month, setMonth] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [viewing, setViewing] = useState(false)

  useEffect(() => {
    if (!target) return
    setConfirmDelete(false)
    if (target.mode === 'add') {
      setTitle(titleOf(target.file))
      setKind(target.kind ?? 'bank_statement')
      setAccountId(bankAccounts[0]?.id ?? '')
      setMonth(thisMonth())
    } else {
      setTitle(target.document.title)
      setKind(target.document.kind)
      setAccountId(target.document.accountId ?? '')
      setMonth(documentMonth(target.document))
    }
    // A fresh form on every opening (the accounts load once, before).
  }, [target])

  const done = async () => {
    onOpenChange(false)
    await Promise.all([
      afterVaultChanged(queryClient),
      queryClient.invalidateQueries({ queryKey: documentKeys.list }),
    ])
  }

  const save = useMutation({
    mutationFn: async () => {
      const place = documentPlace(kind, accountId, month)
      if (target?.mode === 'add') {
        return fileDocument({
          file: target.file,
          kind,
          title: title.trim(),
          ...(place.accountId ? { accountId: place.accountId } : {}),
          ...(place.periodStart && place.periodEnd
            ? { periodStart: place.periodStart, periodEnd: place.periodEnd }
            : {}),
        })
      }
      const document = (target as { document: DocumentDto }).document
      // A receipt (#889) keeps its kind and its operation, a cancellation
      // proof (#948) its subscription: only its name.
      if (document.kind === 'receipt' || document.kind === 'cancellation') {
        return updateDocument(document.id, { title: title.trim() })
      }
      return updateDocument(document.id, {
        title: title.trim(),
        kind,
        ...place,
      })
    },
    onSuccess: async (result) => {
      if ('duplicate' in result && result.duplicate) {
        toast.info('Déjà dans le coffre')
      } else {
        toast.success(
          target?.mode === 'add' ? 'Rangé dans le coffre' : 'Enregistré',
        )
      }
      await done()
    },
    onError: (error) => toast.error(documentErrorMessage(error)),
  })

  const remove = useMutation({
    mutationFn: () =>
      removeDocument(target?.mode === 'edit' ? target.document.id : ''),
    onSuccess: async () => {
      toast.success('Document supprimé')
      await done()
    },
    onError: (error) => toast.error(documentErrorMessage(error)),
  })

  // Attached where it was made: a receipt (#889), a cancellation proof (#948).
  const receipt =
    target?.mode === 'edit' &&
    (target.document.kind === 'receipt' ||
      target.document.kind === 'cancellation')
  const photo =
    target?.mode === 'edit' && target.document.mediaType !== 'application/pdf'

  const [page, setPage] = useState<'form' | 'month' | 'account'>('form')
  useEffect(() => setPage('form'), [target])
  const toForm = () => setPage('form')
  const forAccount =
    !receipt && kind === 'bank_statement' && bankAccounts.length > 0
  const panelPage = documentPage(page, toForm, {
    month,
    onMonth: setMonth,
    accounts: bankAccounts,
    accountId,
    onAccount: setAccountId,
  })

  return (
    <>
      <HalfFormSheet
        open={target !== null}
        onClose={() => onOpenChange(false)}
        title={target?.mode === 'add' ? 'Ranger le PDF' : 'Document'}
        description="Le nom du document, son type, son compte et son mois."
        disabled={!title.trim()}
        loading={save.isPending}
        second={
          target?.mode === 'edit'
            ? {
                icon: Trash2Icon,
                label: 'Supprimer',
                variant: 'danger',
                solid: true,
                onClick: () => setConfirmDelete(true),
              }
            : undefined
        }
        onSubmit={() => save.mutate()}
        page={panelPage}
      >
        <div className={SETTING_GROUP_CLASS}>
          <FieldLine
            icon={KIND_LOOK[kind].icon}
            color={KIND_LOOK[kind].tone}
            label="Nom"
            htmlFor={`${id}-title`}
            stacks
          >
            <input
              id={`${id}-title`}
              autoComplete="off"
              maxLength={TITLE_MAX}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="h-[44px] w-full min-w-0 bg-transparent px-1 text-right text-[16px] font-semibold outline-none max-[359px]:text-left"
            />
          </FieldLine>
        </div>
        {!receipt && <KindTiles value={kind} onChange={setKind} />}
        {!receipt && (
          <div className={SETTING_GROUP_CLASS}>
            {forAccount && (
              <SettingRow
                icon={LandmarkIcon}
                label="Compte"
                className={WHOLE_VALUE}
                value={
                  <RowValue>
                    {bankAccounts.find((a) => a.id === accountId)?.name}
                  </RowValue>
                }
                onClick={() => setPage('account')}
              />
            )}
            <SettingRow
              icon={CalendarIcon}
              label="Mois"
              className={WHOLE_VALUE}
              value={
                <RowValue>{month ? formatMonth(month) : 'Choisir'}</RowValue>
              }
              onClick={() => setPage('month')}
            />
          </div>
        )}
        {target?.mode === 'edit' && (
          <div className={SETTING_GROUP_CLASS}>
            <SettingRow
              icon={EyeIcon}
              label={photo ? 'Voir la photo' : 'Voir le PDF'}
              onClick={() => setViewing(true)}
            />
          </div>
        )}
      </HalfFormSheet>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Supprimer ce document ?"
        description="Il quitte le coffre pour de bon."
        confirmLabel="Supprimer"
        variant="danger"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
      <PdfViewer
        url={
          target?.mode === 'edit' ? documentFileUrl(target.document.id) : null
        }
        title={title}
        open={viewing && target?.mode === 'edit' && !photo}
        onOpenChange={setViewing}
      />
      <ReceiptViewer
        id={viewing && photo ? target.document.id : null}
        onOpenChange={setViewing}
      />
    </>
  )
}

const RowValue = ({ children }: { children: ReactNode }) => (
  <span className="text-foreground font-semibold">{children}</span>
)

const PAGE_SCROLL =
  'space-y-2 px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]'

/** The kinds a document is filed under, a tile each (#1285). */
function KindTiles({
  value,
  onChange,
}: {
  value: DocumentKind
  onChange: (kind: DocumentKind) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Type"
      className="grid grid-cols-3 items-start gap-2 max-[359px]:items-stretch"
    >
      {FILED_KINDS.map((kind) => (
        <button
          key={kind}
          type="button"
          role="radio"
          aria-checked={value === kind}
          onClick={() => onChange(kind)}
          className="card-surface rounded-card aria-checked:ring-primary focus-visible:ring-ring/85 flex min-h-[84px] flex-col items-center justify-center gap-1.5 px-1 py-2 text-[13px] font-medium outline-none focus-visible:ring-3 aria-checked:ring-2"
        >
          <DocumentDisc kind={kind} />
          <span className="text-center leading-tight break-normal">
            {KIND_LOOK[kind].one}
          </span>
        </button>
      ))}
    </div>
  )
}

interface PageFields {
  month: string
  onMonth: (month: string) => void
  accounts: readonly AccountDto[]
  accountId: string
  onAccount: (id: string) => void
}

/** The calendar or the accounts, in the form's place in the same panel. */
function documentPage(
  page: 'form' | 'month' | 'account',
  toForm: () => void,
  fields: PageFields,
): HalfSheetPage | undefined {
  if (page === 'form') return undefined
  if (page === 'month') {
    const max = thisMonth()
    return {
      title: 'Mois',
      onBack: toForm,
      content: (
        <SheetScroll className={PAGE_SCROLL}>
          <MonthPickerPanel
            open
            large
            month={fields.month || max}
            max={max}
            onSelect={(month) => {
              fields.onMonth(month)
              toForm()
            }}
          />
        </SheetScroll>
      ),
    }
  }
  return {
    title: 'Compte',
    onBack: toForm,
    content: (
      <SheetScroll className={PAGE_SCROLL}>
        {fields.accounts.map((account) => (
          <button
            key={account.id}
            type="button"
            aria-pressed={fields.accountId === account.id}
            className="card-surface rounded-card aria-pressed:ring-primary focus-visible:ring-ring/85 flex min-h-[64px] w-full items-center gap-3 px-3 text-left text-[16px] outline-none focus-visible:ring-3 aria-pressed:ring-2"
            onClick={() => {
              fields.onAccount(account.id)
              toForm()
            }}
          >
            <SettingDisc icon={LandmarkIcon} />
            <span className="flex-1 font-medium break-normal">
              {account.name}
            </span>
            {fields.accountId === account.id && (
              <CheckIcon aria-hidden className="text-primary size-5" />
            )}
          </button>
        ))}
      </SheetScroll>
    ),
  }
}
