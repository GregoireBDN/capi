import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Card,
  CardContent,
  NativeSelect,
  NativeSelectOption,
} from '@capi/ui'
import { CircleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import {
  importProfilesControllerInspect,
  importsControllerIdentify,
  importsControllerPreview,
} from '#/api'
import type { AccountDto, CsvInspectionDto, ImportDetailDto } from '#/api'
import { importKeys, importsQuery, MAX_FILE_BYTES, unwrap } from './api'
import { firstAccountId, guessAccountId } from './account-guess'
import { buildQueue, isPdfFile } from './document-queue'
import type { DroppedFile, QueueItem } from './document-queue'
import { isUnrecognisedFormat, uploadErrorMessage } from './errors'
import { FileDropzone } from './FileDropzone'
import { useModuleOn } from '#/lib/modules'
import { ProfileMappingForm } from './ProfileMappingForm'
import { SavedFormats } from './SavedFormats'

interface UploadCardProps {
  /** Transactional accounts only. */
  accounts: AccountDto[]
  /** Account selected first when it is one of `accounts`. */
  defaultAccountId?: string
  /** With the file, kept to change its format from the preview (#433). */
  onPreview: (detail: ImportDetailDto, file: File) => void
  /** Several files, or a PDF: one preview each, in order (#793). */
  onQueue: (queue: QueueItem[]) => void
}

const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  checking: 'Compte courant',
  savings: 'Livret',
}

/**
 * "Livret A · CIC" for the chip (#540); the type too only when two accounts
 * would read the same: "Compte joint · Compte courant (CIC)".
 */
export function accountLabel(
  account: AccountDto,
  accounts: readonly AccountDto[],
): string {
  const short = (a: AccountDto) =>
    a.institution ? `${a.name} · ${a.institution}` : a.name
  const label = short(account)
  if (accounts.filter((a) => short(a) === label).length < 2) return label
  const type = ACCOUNT_TYPE_LABEL[account.type] ?? account.type
  const name =
    account.name.toLowerCase() === type.toLowerCase()
      ? account.name
      : `${account.name} · ${type}`
  return account.institution ? `${name} (${account.institution})` : name
}

/** A bank export (.csv) or a statement PDF (#790). */
function isStatementFile(file: File): boolean {
  return (
    /\.(csv|pdf)$/i.test(file.name) ||
    file.type.includes('csv') ||
    file.type === 'application/pdf'
  )
}

export function UploadCard({
  accounts,
  defaultAccountId,
  onPreview,
  onQueue,
}: UploadCardProps) {
  const history = useQuery(importsQuery)
  const assistant = useModuleOn('assistant')
  /** Picked by hand: wins over any guess. */
  const [picked, setPicked] = useState<string | null>(null)
  /** Guessed from the last file's name. */
  const [guessed, setGuessed] = useState<string | null>(null)
  const accountId =
    picked ??
    guessed ??
    firstAccountId(accounts, history.data, defaultAccountId)
  const [error, setError] = useState<string | null>(null)
  /** A file in no known format, being mapped to a new one (#431). */
  const [mapping, setMapping] = useState<{
    file: File
    inspection: CsvInspectionDto
  } | null>(null)
  const account = accounts.find((a) => a.id === accountId)
  const queryClient = useQueryClient()

  const upload = useMutation({
    mutationFn: async ({ file, to }: { file: File; to: string }) => {
      try {
        // The format is recognised from the header (CIC, standard, saved).
        const detail = await unwrap(
          importsControllerPreview({
            body: { file, accountId: to },
            throwOnError: false,
          }),
        )
        return { detail, file }
      } catch (err) {
        if (!isUnrecognisedFormat(err)) throw err
        const inspection = await unwrap(
          importProfilesControllerInspect({
            body: { file },
            throwOnError: false,
          }),
        )
        return { unknown: { file, inspection } }
      }
    },
    onSuccess: (result) => {
      if ('unknown' in result) {
        setMapping(result.unknown ?? null)
        return
      }
      // The pending import now appears in the history.
      void queryClient.invalidateQueries({ queryKey: importKeys.imports })
      onPreview(result.detail, result.file)
    },
    onError: (err) => setError(uploadErrorMessage(err, assistant)),
  })

  // #793: what each PDF is and where it goes, then one preview each.
  const identify = useMutation({
    mutationFn: async (files: File[]) => {
      const dropped: DroppedFile[] = []
      for (const file of files) {
        if (file.size > MAX_FILE_BYTES) {
          dropped.push({ file, error: 'Plus de 5 Mo.' })
        } else if (isPdfFile(file)) {
          try {
            const identified = await unwrap(
              importsControllerIdentify({
                body: { file },
                throwOnError: false,
              }),
            )
            dropped.push({ file, identified })
          } catch (err) {
            dropped.push({ file, error: uploadErrorMessage(err, assistant) })
          }
        } else if (isStatementFile(file)) {
          dropped.push({ file, csv: true })
        } else {
          dropped.push({ file, error: 'Ni CSV ni PDF.' })
        }
      }
      return buildQueue(dropped, {
        accounts,
        imports: history.data ?? [],
        picked,
        fallback: accountId,
      })
    },
    onSuccess: (queue) => onQueue(queue),
    onError: (err) => setError(uploadErrorMessage(err, assistant)),
  })

  function drop(files: File[]) {
    setError(null)
    const [only] = files
    if (files.length === 1 && !isPdfFile(only)) send(only)
    else if (files.length > 0) identify.mutate(files)
  }

  function send(file: File) {
    setError(null)
    if (picked === null && history.data) {
      const guess = guessAccountId(file.name, history.data, accounts)
      if (guess && guess !== accountId) {
        setGuessed(guess)
        upload.mutate({ file, to: guess })
        return
      }
    }
    if (!isStatementFile(file)) {
      setError('Choisissez un export .csv ou un relevé .pdf de votre banque.')
      return
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('Le fichier dépasse la taille maximale de 5 Mo.')
      return
    }
    upload.mutate({ file, to: accountId })
  }

  return (
    <Card>
      {/* No dashed well inside the card (E, #1093): its edge shows only
          while a file is dragged over it. */}
      <CardContent className="space-y-4 [&_.border-dashed:not([data-dragging])]:border-transparent">
        {mapping ? (
          <ProfileMappingForm
            file={mapping.file}
            accountId={accountId}
            inspection={mapping.inspection}
            defaultName={account?.institution ?? ''}
            onPreview={(detail) => onPreview(detail, mapping.file)}
            onCancel={() => setMapping(null)}
          />
        ) : (
          <FileDropzone
            onFiles={drop}
            title="Ajouter des documents"
            acceptPdf
            multiple
            drive={{ key: 'import', accept: 'releve' }}
            disabled={!accountId}
            busy={upload.isPending || identify.isPending}
          >
            <AccountChip
              accounts={accounts}
              value={accountId}
              disabled={upload.isPending || identify.isPending}
              onChange={(id) => {
                setPicked(id)
                setError(null)
              }}
            />
          </FileDropzone>
        )}

        {error && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>Import impossible</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {!mapping && <SavedFormats />}
      </CardContent>
    </Card>
  )
}

/** The account the file goes to, as a pill under the drop area (#540). */
function AccountChip({
  accounts,
  value,
  disabled,
  onChange,
}: {
  accounts: readonly AccountDto[]
  value: string
  disabled: boolean
  onChange: (id: string) => void
}) {
  return (
    <NativeSelect
      aria-label="Compte"
      className="max-w-full [&>select]:rounded-full [&>select]:pl-4"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      {accounts.map((a) => (
        <NativeSelectOption key={a.id} value={a.id}>
          {accountLabel(a, accounts)}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}
