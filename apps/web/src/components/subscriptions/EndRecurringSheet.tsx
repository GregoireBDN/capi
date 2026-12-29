import { ModuleGate } from '#/lib/modules'
import {
  Button,
  cn,
  DateField,
  Input,
  OptionRow,
  SETTING_GROUP_CLASS,
  SettingDisc,
  SettingRow,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  BanIcon,
  CalendarIcon,
  CalendarPlusIcon,
  PaperclipIcon,
  StickyNoteIcon,
  XIcon,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { toast } from '#/lib/toast'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatSize } from '@capi/shared/documents'
import {
  afterNextCharge,
  afterNextLabel,
  endHint,
  endSummary,
  endWhen,
  isCalendarDate,
} from '@capi/shared/recurring-page'
import { formatDayMonth } from '@capi/shared/recurring'
import {
  afterVaultChanged,
  documentErrorMessage,
  RECEIPT_ACCEPT,
} from '#/components/documents'
import {
  fileCancellationProof,
  pickedFile,
  PROOF_TITLE,
} from './CancellationProof'
import {
  afterRecurringChanged,
  recurringErrorMessage,
  undoableRecurringToast,
  updateRecurringItem,
} from './queries'
import {
  BARE_DATE,
  BARE_TEXT,
  FieldLine,
  HalfFormSheet,
  SheetScroll,
  useWhileOpen,
  WHOLE_VALUE,
} from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'

const NOTES_MAX = 1000

interface EndRecurringSheetProps {
  item: RecurringItemDto | null
  onOpenChange: (open: boolean) => void
  today: string
}

/**
 * The page « Fin », in the form's place: today, after the next charge, or
 * any day (past included) from the calendar. A choice goes back to the form.
 */
function EndDayPage({
  item,
  endedOn,
  today,
  onPick,
}: {
  item: RecurringItemDto
  endedOn: string
  today: string
  onPick: (endedOn: string) => void
}) {
  const id = useId()
  const afterNext = afterNextCharge(item, today)
  const when = endWhen(item, endedOn, today)
  return (
    <SheetScroll className="space-y-3 px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div
        role="radiogroup"
        aria-label="Fin"
        className="card-surface rounded-card overflow-hidden py-1.5"
      >
        <OptionRow
          tone="tint"
          selected={when === 'today'}
          label="Aujourd’hui"
          onClick={() => onPick(today)}
        />
        {afterNext && item.nextExpectedDate && (
          <OptionRow
            tone="tint"
            selected={when === 'next'}
            label={afterNextLabel(item)}
            detail={formatDayMonth(item.nextExpectedDate, today)}
            onClick={() => onPick(afterNext)}
          />
        )}
      </div>
      <div className={SETTING_GROUP_CLASS}>
        <FieldLine
          icon={CalendarPlusIcon}
          color="var(--chart-1)"
          label="Un autre jour"
          htmlFor={`${id}-day`}
          stacks
        >
          <DateField
            id={`${id}-day`}
            title="Fin"
            today={today}
            value={when === 'other' ? endedOn : ''}
            placeholder="Choisir"
            onChange={(day) => day && onPick(day)}
            className={cn(
              BARE_DATE,
              'max-[359px]:justify-start max-[359px]:px-0',
            )}
          />
        </FieldLine>
      </div>
    </SheetScroll>
  )
}

/** The provider's letter (#948), picked now and filed once the end is saved. */
function ProofRow({
  proof,
  onChange,
}: {
  proof: File | null
  onChange: (proof: File | null) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={RECEIPT_ACCEPT}
        aria-label={PROOF_TITLE}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => onChange(pickedFile(event))}
      />
      {proof ? (
        <div className="flex min-h-[56px] items-center gap-3 px-3 text-[16px]">
          <SettingDisc icon={PaperclipIcon} color="var(--chart-3)" />
          <span className="flex-1 py-2 break-normal">Preuve</span>
          <span className="text-muted-foreground tabular-nums">
            {formatSize(proof.size)}
          </span>
          <Button
            type="button"
            iconOnly
            ghost
            variant="secondary"
            className="touch-hitbox -mr-1"
            aria-label="Retirer la preuve"
            iconStart={<XIcon />}
            onClick={() => onChange(null)}
          />
        </div>
      ) : (
        <SettingRow
          className={WHOLE_VALUE}
          icon={PaperclipIcon}
          color="var(--chart-3)"
          label="Preuve"
          value="Ajouter"
          onClick={() => input.current?.click()}
        />
      )}
    </>
  )
}

/**
 * « Résilier » (#270, redone short in #1268, one design with the app): three
 * rows, « Fin » (the first day no charge is expected any more; its choices
 * are a page of the panel), a note and the provider's letter (#948), then
 * the key. From that day the item leaves the forecast, the totals and the
 * upcoming debits; the toast offers « Annuler ». Also changes the date of an
 * item already cancelled.
 */
export function EndRecurringSheet({
  item: opened,
  onOpenChange,
  today,
}: EndRecurringSheetProps) {
  const queryClient = useQueryClient()
  const id = useId()
  const open = opened !== null
  const item = useWhileOpen(open, opened)
  const [endedOn, setEndedOn] = useState('')
  const [notes, setNotes] = useState('')
  const [choosingDay, setChoosingDay] = useState(false)
  /** Filed once the date is saved. */
  const [proof, setProof] = useState<File | null>(null)

  // Fresh form on every opening.
  useEffect(() => {
    if (!opened) return
    setEndedOn(opened.endedOn ?? afterNextCharge(opened, today) ?? today)
    setNotes(opened.notes ?? '')
    setChoosingDay(false)
    setProof(null)
  }, [opened, today])

  const save = useMutation({
    mutationFn: (body: { endedOn: string; notes: string | null }) =>
      updateRecurringItem(item!.id, body),
    onSuccess: async (saved) => {
      const previous = { endedOn: item!.endedOn, notes: item!.notes }
      onOpenChange(false)
      if (proof) {
        // Its own request: the cancellation stands even if the file fails.
        fileCancellationProof(saved, proof)
          .then(() =>
            Promise.all([
              afterRecurringChanged(queryClient),
              afterVaultChanged(queryClient),
            ]),
          )
          .catch((error: unknown) => toast.error(documentErrorMessage(error)))
      }
      undoableRecurringToast(
        queryClient,
        `Résilié au ${formatDayMonth(saved.endedOn!, today)} · ${saved.name}`,
        saved.id,
        previous,
      )
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })

  if (!item) return null
  const editing = item.endedOn != null
  const page: HalfSheetPage | undefined = choosingDay
    ? {
        title: 'Fin',
        onBack: () => setChoosingDay(false),
        content: (
          <EndDayPage
            item={item}
            endedOn={endedOn}
            today={today}
            onPick={(day) => {
              setEndedOn(day)
              setChoosingDay(false)
            }}
          />
        ),
      }
    : undefined

  return (
    <HalfFormSheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={editing ? 'Date de fin' : `Résilier ${item.name}`}
      description="Le jour de fin, une note et la preuve de résiliation."
      disabled={!isCalendarDate(endedOn)}
      loading={save.isPending}
      main={
        editing
          ? undefined
          : { icon: BanIcon, label: 'Résilier', variant: 'danger' }
      }
      onSubmit={() => save.mutate({ endedOn, notes: notes.trim() || null })}
      page={page}
    >
      <div className={SETTING_GROUP_CLASS}>
        <SettingRow
          className={WHOLE_VALUE}
          icon={CalendarIcon}
          color="var(--chart-1)"
          label="Fin"
          value={endSummary(item, endedOn, today)}
          onClick={() => setChoosingDay(true)}
        />
        <FieldLine
          icon={StickyNoteIcon}
          color="var(--chart-5)"
          label="Note"
          htmlFor={`${id}-notes`}
        >
          <Input
            id={`${id}-notes`}
            maxLength={NOTES_MAX}
            value={notes}
            placeholder="Facultative"
            autoComplete="off"
            className={BARE_TEXT}
            onChange={(event) => setNotes(event.target.value)}
          />
        </FieldLine>
        {/* Now, or later from the editor. */}
        <ModuleGate id="documents">
          {!item.cancellationProofId && (
            <ProofRow proof={proof} onChange={setProof} />
          )}
        </ModuleGate>
      </div>
      {isCalendarDate(endedOn) && (
        <p className="text-muted-foreground px-3 text-sm">
          {endHint(endedOn, today)}
        </p>
      )}
    </HalfFormSheet>
  )
}
