import { cn, Spinner } from '@capi/ui'
import { FileUpIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { DriveLogo } from '#/components/drive/DriveLogo'
import { useDrivePicker } from '#/components/drive/DrivePicker'
import type { DriveAccept } from '#/components/drive/protocol'

interface FileDropzoneProps {
  onFile?: (file: File) => void
  /** With `multiple`: every file picked or dropped, in order (#793). */
  onFiles?: (files: File[]) => void
  /** Take several files at once. */
  multiple?: boolean
  disabled?: boolean
  busy?: boolean
  /** What a tap does. */
  title?: string
  /** Line under the title (format and size limit). */
  hint?: string
  /** Under the label: the account the file goes to (#540). */
  children?: ReactNode
  /** Also take a PDF (a bank statement, #790). */
  acceptPdf?: boolean
  /**
   * Also from Google Drive (#898), when the server has it: « Fichier »
   * and « Drive » side by side (the owner's « B · Deux sources »). `key`
   * names this screen for the trip to Google and back.
   */
  drive?: { key: string; accept: DriveAccept }
}

const CSV_TYPES =
  '.csv,text/csv,text/comma-separated-values,application/vnd.ms-excel'

/**
 * CSV picker: a tap opens the native file picker (phones), a drop anywhere
 * on the area works on desktop. The input is reset after each pick so the
 * same file can be sent again.
 */
export function FileDropzone({
  onFile,
  onFiles,
  multiple = false,
  disabled,
  busy,
  title = 'Choisir un fichier CSV',
  hint,
  children,
  acceptPdf = false,
  drive,
}: FileDropzoneProps) {
  const inputId = useId()
  const [dragging, setDragging] = useState(false)

  function take(files: File[]) {
    if (multiple && onFiles) {
      if (files.length > 0) onFiles(files)
      return
    }
    const file = files.at(0)
    if (file) onFile?.(file)
  }

  const fromDrive = useDrivePicker({
    driveKey: drive?.key ?? '',
    accept: drive?.accept ?? 'csv',
    multiple: multiple && Boolean(onFiles),
    onFiles: take,
  })
  const withDrive = drive !== undefined && fromDrive.available
  const working = busy || fromDrive.busy
  const inactive = disabled || working

  function pick(files: FileList | null) {
    if (!files || inactive) return
    take([...files])
  }

  return (
    <div
      data-dragging={dragging || undefined}
      onDragOver={(event) => {
        event.preventDefault()
        if (!inactive) setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        pick(event.dataTransfer.files)
      }}
      className={cn(
        'rounded-card flex flex-col items-center gap-3 border-2 border-dashed px-4 py-5 text-center transition-colors',
        'focus-within:ring-ring focus-within:ring-2 focus-within:ring-offset-2',
        'data-[dragging]:border-primary data-[dragging]:bg-primary/5',
      )}
    >
      {withDrive && !working ? (
        <div
          className={cn(
            'grid w-full grid-cols-2 gap-3',
            inactive && 'pointer-events-none opacity-60',
          )}
        >
          <label
            htmlFor={inputId}
            className="flex cursor-pointer flex-col items-center gap-2 py-1"
          >
            <span
              aria-hidden
              className="bg-primary/10 text-primary grid size-12 place-items-center rounded-full"
            >
              <FileUpIcon className="size-6" />
            </span>
            <span className="font-semibold whitespace-nowrap">Fichier</span>
          </label>
          <button
            type="button"
            onClick={fromDrive.open}
            disabled={inactive}
            className="flex flex-col items-center gap-2 py-1"
          >
            <span
              aria-hidden
              className="bg-glass-fill grid size-12 place-items-center rounded-full"
            >
              <DriveLogo className="size-6" />
            </span>
            <span className="font-semibold whitespace-nowrap">Drive</span>
          </button>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className={cn(
            'flex cursor-pointer flex-col items-center gap-2',
            inactive && 'pointer-events-none opacity-60',
          )}
        >
          <span
            aria-hidden
            className="bg-primary/10 text-primary grid size-12 place-items-center rounded-full"
          >
            {working ? (
              <Spinner className="size-6" />
            ) : (
              <FileUpIcon className="size-6" />
            )}
          </span>
          {working ? (
            <span className="font-semibold" role="status">
              Analyse du fichier…
            </span>
          ) : (
            <>
              <span className="font-semibold">
                {title}
                <span className="text-muted-foreground hidden font-normal md:inline">
                  {' '}
                  ou le déposer ici
                </span>
              </span>
              {hint && (
                <span className="text-muted-foreground text-xs">{hint}</span>
              )}
            </>
          )}
        </label>
      )}
      {fromDrive.error && (
        <span role="alert" className="text-destructive text-sm">
          {fromDrive.error}
        </span>
      )}
      {children}
      {drive && fromDrive.sheet}
      <input
        id={inputId}
        type="file"
        accept={acceptPdf ? `${CSV_TYPES},.pdf,application/pdf` : CSV_TYPES}
        className="sr-only"
        multiple={multiple}
        aria-label={acceptPdf ? 'Fichier CSV ou PDF' : 'Fichier CSV'}
        disabled={inactive}
        onChange={(event) => {
          pick(event.target.files)
          event.target.value = ''
        }}
      />
    </div>
  )
}
