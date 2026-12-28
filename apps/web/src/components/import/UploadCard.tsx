import {
  IMPORT_MAX_BYTES,
  buildQueue,
  isPdfFile,
  isStatementFile,
} from '@capi/shared/import-queue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  NativeSelect,
  NativeSelectOption,
} from '@capi/ui'
import { CircleAlertIcon, CircleHelpIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  importProfilesControllerInspect,
  importsControllerIdentify,
  importsControllerPreview,
} from '#/api'
import type { AccountDto, CsvInspectionDto, ImportDetailDto } from '#/api'
import { importKeys, importsQuery, unwrap } from './api'
import {
  accountLabel,
  firstAccountId,
  guessAccountId,
} from '@capi/shared/statements'
import type {
  DroppedFile as Dropped,
  QueueItem as Queued,
} from '@capi/shared/import-queue'
import { isUnrecognisedFormat, uploadErrorMessage } from './errors'
import { BankGuideSheet } from '#/components/bank-guide'
import { FileDropzone } from './FileDropzone'
import { useModuleOn } from '#/lib/modules'
import { ProfileMappingForm } from './ProfileMappingForm'
import { SavedFormats } from './SavedFormats'

type QueueItem = Queued<File>
type DroppedFile = Dropped<File>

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
  /** « Où trouver mon fichier ? » (#1594): the bank's export, step by step. */
  const [guided, setGuided] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  /** The guide's last key: back to the file, whose picker opens. */
  function pickFile() {
    setMapping(null)
    // Once the dropzone is back, when the guide was opened over a mapping.
    requestAnimationFrame(() =>
      card.current
        ?.querySelector<HTMLInputElement>('input[type=file]')
        ?.click(),
    )
  }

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
        if (file.size > IMPORT_MAX_BYTES) {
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
    if (file.size > IMPORT_MAX_BYTES) {
      setError('Le fichier dépasse la taille maximale de 5 Mo.')
      return
    }
    upload.mutate({ file, to: accountId })
  }

  return (
    <Card>
      {/* No dashed well inside the card (E, #1093): its edge shows only
          while a file is dragged over it. */}
      <CardContent
        ref={card}
        className="space-y-4 [&_.border-dashed:not([data-dragging])]:border-transparent"
      >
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

        <Button
          variant="secondary"
          ghost
          className="mx-auto flex"
          onClick={() => setGuided(true)}
        >
          <CircleHelpIcon aria-hidden />
          Où trouver mon fichier ?
        </Button>
        <BankGuideSheet
          open={guided}
          bankName={account?.institution}
          onClose={() => setGuided(false)}
          onDrop={pickFile}
        />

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
