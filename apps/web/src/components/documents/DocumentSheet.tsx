import {
  Button,
  cn,
  Field,
  FieldLabel,
  Input,
  NativeSelect,
  NativeSelectOption,
  Sheet,
  SheetContent,
  ToggleGroup,
  ToggleGroupItem,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileTextIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type { DocumentDto, DocumentKind } from '#/api/types.gen'
import { CHIP_CLASS, CHIP_ON } from '#/components/shared'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_SCREEN,
  FormSheetMoreActions,
  SheetScroll,
} from '#/components/sheets'
import { accountsQuery } from '#/lib/queries'
import { documentMonth, monthPeriod } from './document-groups'
import { KIND_LOOK } from './DocumentDisc'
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
  const isMobile = useIsMobile()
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
      const period = /^\d{4}-\d{2}$/.test(month) ? monthPeriod(month) : null
      const account = kind === 'bank_statement' && accountId ? accountId : null
      if (target?.mode === 'add') {
        return fileDocument({
          file: target.file,
          kind,
          title: title.trim(),
          ...(account ? { accountId: account } : {}),
          ...(period
            ? { periodStart: period.start, periodEnd: period.end }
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
        accountId: account,
        periodStart: period?.start ?? null,
        periodEnd: period?.end ?? null,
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

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    save.mutate()
  }

  return (
    <>
      <Sheet open={target !== null} onOpenChange={onOpenChange}>
        <SheetContent
          side={editorSide(isMobile)}
          className={isMobile ? FORM_SHEET_SCREEN : 'overflow-y-auto'}
        >
          {target && (
            <>
              <EditorHeader
                title={target.mode === 'add' ? 'Ranger le PDF' : 'Document'}
                action={{
                  type: 'submit',
                  form: `${id}-form`,
                  label: target.mode === 'add' ? 'Ranger' : 'Enregistrer',
                  disabled: !title.trim(),
                  loading: save.isPending,
                }}
              />
              <SheetScroll>
                <form
                  id={`${id}-form`}
                  noValidate
                  onSubmit={submit}
                  className="space-y-4 px-4 pb-6"
                >
                  {target.mode === 'edit' && (
                    <Button
                      type="button"
                      size="lg"
                      className="w-full"
                      iconStart={<FileTextIcon />}
                      onClick={() => setViewing(true)}
                    >
                      {photo ? 'Voir la photo' : 'Voir le PDF'}
                    </Button>
                  )}
                  <Field>
                    <FieldLabel htmlFor={`${id}-title`}>Nom</FieldLabel>
                    <Input
                      id={`${id}-title`}
                      autoComplete="off"
                      maxLength={TITLE_MAX}
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                    />
                  </Field>
                  {!receipt && (
                    <Field>
                      <FieldLabel id={`${id}-kind`}>Type</FieldLabel>
                      <ToggleGroup
                        type="single"
                        spacing={1.5}
                        aria-labelledby={`${id}-kind`}
                        className="flex-wrap"
                        value={kind}
                        onValueChange={(next) => {
                          if (next) setKind(next as DocumentKind)
                        }}
                      >
                        {(Object.keys(KIND_LOOK) as DocumentKind[])
                          // A receipt is made on its operation (#889), a
                          // proof on its subscription (#948).
                          .filter(
                            (k) => k !== 'receipt' && k !== 'cancellation',
                          )
                          .map((k) => (
                            <ToggleGroupItem
                              key={k}
                              value={k}
                              className={cn(CHIP_CLASS, CHIP_ON)}
                            >
                              {KIND_LOOK[k].one}
                            </ToggleGroupItem>
                          ))}
                      </ToggleGroup>
                    </Field>
                  )}
                  {!receipt &&
                    kind === 'bank_statement' &&
                    bankAccounts.length > 0 && (
                      <Field>
                        <FieldLabel htmlFor={`${id}-account`}>
                          Compte
                        </FieldLabel>
                        <NativeSelect
                          id={`${id}-account`}
                          className="w-full"
                          value={accountId}
                          onChange={(event) => setAccountId(event.target.value)}
                        >
                          {bankAccounts.map((account) => (
                            <NativeSelectOption
                              key={account.id}
                              value={account.id}
                            >
                              {account.name}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                      </Field>
                    )}
                  {!receipt && (
                    <Field>
                      <FieldLabel htmlFor={`${id}-month`}>Mois</FieldLabel>
                      <Input
                        id={`${id}-month`}
                        type="month"
                        value={month}
                        onChange={(event) => setMonth(event.target.value)}
                      />
                    </Field>
                  )}
                  {target.mode === 'edit' && (
                    <FormSheetMoreActions>
                      <Button
                        type="button"
                        variant="danger"
                        ghost={!confirmDelete}
                        loading={remove.isPending}
                        onClick={() =>
                          confirmDelete
                            ? remove.mutate()
                            : setConfirmDelete(true)
                        }
                      >
                        <Trash2Icon aria-hidden />
                        {confirmDelete ? 'Supprimer pour de bon' : 'Supprimer'}
                      </Button>
                    </FormSheetMoreActions>
                  )}
                </form>
              </SheetScroll>
            </>
          )}
        </SheetContent>
      </Sheet>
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
