import { cn, Spinner } from '@capi/ui'
import { FileUpIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'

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
}: FileDropzoneProps) {
  const inputId = useId()
  const [dragging, setDragging] = useState(false)
  const inactive = disabled || busy

  function pick(files: FileList | null) {
    if (!files || inactive) return
    if (multiple && onFiles) {
      if (files.length > 0) onFiles([...files])
      return
    }
    const file = files.item(0)
    if (file) onFile?.(file)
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
          {busy ? (
            <Spinner className="size-6" />
          ) : (
            <FileUpIcon className="size-6" />
          )}
        </span>
        {busy ? (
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
      {children}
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
