import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  NativeSelect,
  NativeSelectOption,
  SegmentedControl,
  SegmentedControlItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@capi/ui'
import { CircleAlertIcon } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import {
  importProfilesControllerCreate,
  importProfilesControllerUpdate,
  importsControllerPreview,
} from '#/api'
import type { CsvInspectionDto, ImportDetailDto, ImportProfileDto } from '#/api'
import {
  DATE_FORMAT_LABEL,
  DECIMAL_LABEL,
  ENCODING_LABEL,
  formatBody,
  formatInvalid,
  startFormat,
} from '@capi/shared/import-format'
import type {
  CsvDateFormat,
  CsvEncoding,
  DecimalSeparator,
  FormatField,
} from '@capi/shared/import-format'
import { importKeys, unwrap } from './api'
import { profileErrorMessage, uploadErrorMessage } from './errors'

/** First lines shown to help tell the columns apart. */
const SAMPLE_SHOWN = 3

interface ProfileMappingFormProps {
  file: File
  accountId: string
  inspection: CsvInspectionDto
  /** Suggested name of the source (the account's bank). */
  defaultName?: string
  /**
   * The saved format the file was read with, to change (#433): the form
   * starts from it and saves over it instead of creating one.
   */
  profile?: ImportProfileDto
  onPreview: (detail: ImportDetailDto) => void
  onCancel: () => void
}

/**
 * A file in no known format (#431): the owner says which column is which,
 * the mapping is saved as an import profile, and the file is previewed with
 * it. The next file with the same header is recognised.
 */
export function ProfileMappingForm({
  file,
  accountId,
  inspection,
  defaultName = '',
  profile,
  onPreview,
  onCancel,
}: ProfileMappingFormProps) {
  const id = useId()
  const queryClient = useQueryClient()
  const { headers } = inspection
  const [draft, setDraft] = useState(() =>
    startFormat(inspection, { saved: profile, defaultName }),
  )
  const { name, mode, mapping, dateFormat, decimal, encoding } = draft
  const [error, setError] = useState<string | null>(null)
  /** Saved but not previewed yet (a failed preview is retried with it). */
  const saved = useRef<string | null>(null)
  const invalid = formatInvalid(draft)

  const saveProfile = async (): Promise<string> => {
    try {
      const body = formatBody(draft, inspection)
      const stored = await unwrap(
        profile
          ? importProfilesControllerUpdate({
              path: { id: profile.id },
              body,
              throwOnError: false,
            })
          : importProfilesControllerCreate({ body, throwOnError: false }),
      )
      return stored.id
    } catch (err) {
      throw new Error(profileErrorMessage(err))
    }
  }

  const save = useMutation({
    mutationFn: async () => {
      if (saved.current === null) {
        saved.current = await saveProfile()
        void queryClient.invalidateQueries({ queryKey: importKeys.profiles })
      }
      const profileId = saved.current
      try {
        return await unwrap(
          importsControllerPreview({
            body: { file, accountId, profileId },
            throwOnError: false,
          }),
        )
      } catch (err) {
        throw new Error(uploadErrorMessage(err))
      }
    },
    onSuccess: (detail) => {
      void queryClient.invalidateQueries({ queryKey: importKeys.imports })
      onPreview(detail)
    },
    onError: (err) => setError(err.message),
  })

  const columnSelect = (
    field: FormatField,
    label: string,
    options: { optional?: boolean; help?: string } = {},
  ) => (
    <Field key={field}>
      <FieldLabel htmlFor={`${id}-${field}`}>{label}</FieldLabel>
      <NativeSelect
        id={`${id}-${field}`}
        className="w-full"
        value={mapping[field]}
        disabled={save.isPending}
        onChange={(event) => {
          setDraft((current) => ({
            ...current,
            mapping: { ...current.mapping, [field]: event.target.value },
          }))
          setError(null)
        }}
      >
        <NativeSelectOption value="">
          {options.optional ? 'Aucune' : 'Choisir une colonne'}
        </NativeSelectOption>
        {headers.map((header, index) =>
          header === '' ? null : (
            <NativeSelectOption key={`${header}-${index}`} value={header}>
              {header}
            </NativeSelectOption>
          ),
        )}
      </NativeSelect>
      {options.help && <FieldDescription>{options.help}</FieldDescription>}
    </Field>
  )

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (invalid === null) save.mutate()
      }}
    >
      <div className="space-y-1">
        <h3 className="font-medium">
          {profile ? 'Changer le format' : 'Nouveau format de relevé'}
        </h3>
        <p className="text-muted-foreground text-sm">
          {profile
            ? `« ${file.name} » est lu avec le format « ${profile.name} ». Corrigez les colonnes : le fichier sera relu, et le format servira ainsi aux prochains fichiers.`
            : `« ${file.name} » n’est dans aucun format connu. Indiquez quelle colonne est laquelle : le format sera retenu pour les prochains fichiers de cette banque.`}
        </p>
      </div>

      <div className="bg-muted/40 rounded-control overflow-hidden">
        <Table aria-label="Premières lignes du fichier">
          <TableHeader>
            <TableRow>
              {headers.map((header, index) => (
                <TableHead
                  key={`${header}-${index}`}
                  className="whitespace-nowrap"
                >
                  {header || '—'}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {inspection.sample.slice(0, SAMPLE_SHOWN).map((cells, row) => (
              <TableRow key={row}>
                {cells.map((cell, index) => (
                  <TableCell key={index} className="whitespace-nowrap">
                    {cell}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Field>
        <FieldLabel htmlFor={`${id}-name`}>Nom du format</FieldLabel>
        <Input
          id={`${id}-name`}
          value={name}
          maxLength={100}
          placeholder="Ex. Banque en ligne"
          disabled={save.isPending}
          onChange={(event) => {
            setDraft((current) => ({ ...current, name: event.target.value }))
            setError(null)
          }}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        {columnSelect('date', 'Date')}
        {columnSelect('label', 'Libellé')}
      </div>

      <div className="space-y-3">
        <SegmentedControl
          aria-label="Montant"
          value={mode}
          onValueChange={(value) => {
            setDraft((current) => ({ ...current, mode: value }))
            setError(null)
          }}
          fullWidth
          disabled={save.isPending}
        >
          <SegmentedControlItem value="amount">
            Une colonne
          </SegmentedControlItem>
          <SegmentedControlItem value="debitCredit">
            Débit et crédit
          </SegmentedControlItem>
        </SegmentedControl>
        {mode === 'amount' ? (
          columnSelect('amount', 'Montant', {
            help: 'Négatif pour une dépense, positif pour une rentrée.',
          })
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {columnSelect('debit', 'Débit')}
            {columnSelect('credit', 'Crédit')}
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {columnSelect('balance', 'Solde', {
          optional: true,
          help: 'Sert à vérifier qu’aucune opération ne manque.',
        })}
        {columnSelect('valueDate', 'Date de valeur', { optional: true })}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel htmlFor={`${id}-date-format`}>Dates</FieldLabel>
          <NativeSelect
            id={`${id}-date-format`}
            className="w-full"
            value={dateFormat}
            disabled={save.isPending}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                dateFormat: event.target.value as CsvDateFormat,
              }))
            }
          >
            {(Object.keys(DATE_FORMAT_LABEL) as CsvDateFormat[]).map(
              (format) => (
                <NativeSelectOption key={format} value={format}>
                  {DATE_FORMAT_LABEL[format]}
                </NativeSelectOption>
              ),
            )}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-decimal`}>Décimales</FieldLabel>
          <NativeSelect
            id={`${id}-decimal`}
            className="w-full"
            value={decimal}
            disabled={save.isPending}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                decimal: event.target.value as DecimalSeparator,
              }))
            }
          >
            {(Object.keys(DECIMAL_LABEL) as DecimalSeparator[]).map((value) => (
              <NativeSelectOption key={value} value={value}>
                {DECIMAL_LABEL[value]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-encoding`}>Encodage</FieldLabel>
          <NativeSelect
            id={`${id}-encoding`}
            className="w-full"
            value={encoding}
            disabled={save.isPending}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                encoding: event.target.value as CsvEncoding,
              }))
            }
          >
            {(Object.keys(ENCODING_LABEL) as CsvEncoding[]).map((value) => (
              <NativeSelectOption key={value} value={value}>
                {ENCODING_LABEL[value]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </div>

      {invalid !== null ? (
        <FieldError>{invalid}</FieldError>
      ) : (
        <FieldDescription>
          Rien n’est importé avant l’aperçu : vous vérifierez chaque ligne lue.
        </FieldDescription>
      )}

      {error && (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Format non enregistré</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          outline
          disabled={save.isPending}
          onClick={onCancel}
        >
          Annuler
        </Button>
        <Button type="submit" disabled={invalid !== null || save.isPending}>
          {save.isPending
            ? 'Lecture…'
            : profile
              ? 'Enregistrer et relire'
              : 'Enregistrer et prévisualiser'}
        </Button>
      </div>
    </form>
  )
}
