import {
  Button,
  cn,
  FieldError,
  PANEL_FIRST_ROW,
  SETTING_GROUP_CLASS,
  SettingDisc,
  SettingNoteRow,
  SettingRow,
  SettingSwitchRow,
  useIsMobile,
} from '@capi/ui'
import {
  FlagIcon,
  HandCoinsIcon,
  LockIcon,
  PencilLineIcon,
  ReceiptTextIcon,
  StickyNoteIcon,
  ZapIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { TransactionDto } from '#/api/types.gen'
import { ReceiptFieldIfOn } from '#/components/documents'
import { DeleteKey, FormSheetMoreActions } from '#/components/sheets'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { LABEL_MAX, NOTE_MAX } from './manual-steps'

/**
 * A row of the options card that is a field (#1246, « Lignes blanches »):
 * its disc, then the words typed in place, no title above.
 */
const FIELD_ROW =
  'focus-within:bg-muted/40 flex min-h-[56px] items-center gap-3 px-3 text-[16px] transition-colors'
const FIELD_INPUT =
  'placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent py-3 outline-none'

/** The label: typed, or the bank's. */
function LabelField({
  id,
  bankLabel,
  label,
  onChange,
  error,
  placeholder,
  shown,
  named,
}: {
  id: string
  /** A bank row's label, shown, never changed. */
  bankLabel: string | null
  label: string
  onChange: (label: string) => void
  /** Its error, once shown. */
  error: string | null
  placeholder: string
  /** Not when the card on top says it all (#1917). */
  shown: boolean
  /** An edit: « Nom », said back on the card as it is typed (#1917). */
  named: boolean
}) {
  const isMobile = useIsMobile()
  if (!shown) return null
  const title = named ? 'Nom' : 'Libellé'
  return (
    <div className={FIELD_ROW}>
      <SettingDisc icon={PencilLineIcon} color="var(--chart-1)" />
      {bankLabel !== null ? (
        <p
          id={`${id}-label`}
          aria-label="Libellé de la banque"
          className="min-w-0 flex-1 py-3 break-words"
        >
          {bankLabel}
        </p>
      ) : (
        <>
          {named && (
            <span className="shrink-0" aria-hidden>
              {title}
            </span>
          )}
          <input
            id={`${id}-label`}
            aria-label={title}
            className={cn(
              FIELD_INPUT,
              named && 'text-right font-semibold placeholder:font-normal',
            )}
            autoComplete="off"
            enterKeyHint="done"
            maxLength={LABEL_MAX}
            placeholder={placeholder}
            value={label}
            aria-invalid={error !== null}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              // "OK" on a phone closes the keyboard.
              if (isMobile && event.key === 'Enter') {
                event.preventDefault()
                event.currentTarget.blur()
              }
            }}
          />
        </>
      )}
    </div>
  )
}

/** « Rétablir les valeurs de la banque » of a row corrected before. */
function RestoreBank({
  item,
  restoreBank,
  onToggle,
}: {
  item: TransactionDto
  /** The bank's values come back at ✓. */
  restoreBank: boolean
  onToggle: () => void
}) {
  return (
    <div className="bg-muted/40 space-y-2 rounded-md px-3 py-2.5">
      <p className="text-muted-foreground text-sm">
        {restoreBank
          ? 'Les valeurs de la banque seront rétablies à l’enregistrement : '
          : 'Corrigée à la main avant : la banque dit '}
        {formatCents(item.originalAmountCents ?? item.amountCents)} le{' '}
        {formatCalendarDate(item.originalBookingDate ?? item.bookingDate)}.
      </p>
      <Button type="button" variant="secondary" outline onClick={onToggle}>
        {restoreBank
          ? 'Garder la correction'
          : 'Rétablir les valeurs de la banque'}
      </Button>
    </div>
  )
}

/** Adding an expense (#398): who shares it, or my part of what someone paid. */
interface AddShare {
  /** Someone else paid: who, and the owner's part. */
  paidBy: { name: string; part: string } | null
  /** Its category shares it already (#1879): its card says who. */
  usual: boolean
  /** Who shares it, when someone does. */
  sharedNames: string | null
  invalid: boolean
  showError: boolean
  onOpen: (detour: 'mine' | 'share') => void
}

function AddShareRow({ share }: { share: AddShare }) {
  const { paidBy, usual, invalid } = share
  return paidBy ? (
    <SettingRow
      icon={ReceiptTextIcon}
      color="var(--chart-2)"
      label={`Je dois à ${paidBy.name}`}
      value={paidBy.part}
      // An amount is never cut: under the name when both don't fit.
      className="[&_[data-slot=setting-value]]:flex-none [&>:has([data-slot=setting-value])]:justify-between"
      aria-invalid={invalid || undefined}
      onClick={() => share.onOpen('mine')}
    />
  ) : (
    <SettingRow
      icon={HandCoinsIcon}
      color="var(--chart-2)"
      label={usual ? 'Partager autrement' : 'Partager'}
      // Who shares it, once someone does.
      value={(!usual && share.sharedNames) || undefined}
      aria-invalid={invalid || undefined}
      onClick={() => share.onOpen('share')}
    />
  )
}

/** The share's error, under the card. */
function AddShareError({ share }: { share: AddShare }) {
  if (!share.showError || !share.invalid) return null
  return (
    <FieldError>
      {share.paidBy
        ? 'Ma part doit être entre 0 et l’addition.'
        : 'Les parts dépassent la dépense'}
    </FieldError>
  )
}

/** « Exceptionnelle », and « À revoir » on an edit. */
function SettingsRows({
  isOneOff,
  onOneOffChange,
  needsReview,
}: {
  isOneOff: boolean
  onOneOffChange: (isOneOff: boolean) => void
  /** An edit's « À revoir ». */
  needsReview: { checked: boolean; onChange: (checked: boolean) => void } | null
}) {
  // No sentence under it (#1246): what it does is said where it counts.
  return (
    <>
      <SettingSwitchRow
        icon={ZapIcon}
        color="var(--chart-4)"
        label="Exceptionnelle"
        checked={isOneOff}
        onCheckedChange={onOneOffChange}
      />
      {needsReview && (
        <SettingSwitchRow
          icon={FlagIcon}
          color="var(--chart-5)"
          label="À revoir"
          checked={needsReview.checked}
          onCheckedChange={needsReview.onChange}
        />
      )}
    </>
  )
}

/** « Supprimer l’opération » of one entered by hand. */
function ManualDelete({ onDelete }: { onDelete: () => void }) {
  return (
    <FormSheetMoreActions>
      <p className="text-muted-foreground text-xs">
        Saisie à la main : l’import du relevé la remplacera par l’opération de
        la banque, en gardant sa catégorie, sa note et sa répartition.
      </p>
      <DeleteKey onClick={onDelete}>Supprimer l’opération</DeleteKey>
    </FormSheetMoreActions>
  )
}

/** The receipt of the operation (#889): chosen, kept or taken off. */
interface ReceiptChoice {
  savedId: string | null
  file: File | null
  detached: boolean
  onPick: (file: File) => void
  onRemove: () => void
  onOpen: (id: string) => void
}

interface ManualOptionsStepProps {
  id: string
  recap: ReactNode
  /** A bank row's edit: the bank's amount and day are said locked. */
  bankLocked: boolean
  receipt: ReceiptChoice | null
  label: Parameters<typeof LabelField>[0]
  /** A bank row corrected before: its restore. */
  restore: Parameters<typeof RestoreBank>[0] | null
  share: AddShare | null
  /** What a shared category does with it (#1879), nothing otherwise. */
  sharing: ReactNode
  /** An edit's own rows (split, share, repayment…). */
  editRows: ReactNode
  /** What someone else pays every month: neither one-off nor note. */
  monthly: boolean
  settings: Parameters<typeof SettingsRows>[0]
  note: string
  onNoteChange: (note: string) => void
  /** One entered by hand: its delete. */
  onDelete: (() => void) | null
}

/** The note, typed in place on the last row. */
function NoteRow({
  id,
  note,
  onChange,
}: {
  id: string
  note: string
  onChange: (note: string) => void
}) {
  return (
    <SettingNoteRow
      id={`${id}-note`}
      icon={StickyNoteIcon}
      color="var(--chart-7)"
      maxLength={NOTE_MAX}
      value={note}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

/**
 * « Options » (#1246, the owner's « Lignes blanches »): one white card, a
 * row each, a disc and few words: the label, the receipt, « Partager »,
 * « Exceptionnelle », the note. What only an edit has comes under it.
 */
export function ManualOptionsStep(props: ManualOptionsStepProps) {
  const { id } = props
  return (
    <div
      data-sheet-scroll=""
      className={cn(
        'min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-6',
        // An edit starts on its card, without a bar (#1917).
        props.label.named ? PANEL_FIRST_ROW : 'pt-4',
      )}
    >
      {props.recap}
      {props.bankLocked && (
        // Said once, where an imported row's edit opens (#398).
        <p className="text-muted-foreground -mt-3 flex items-center justify-center gap-1.5 text-center text-xs">
          <LockIcon aria-hidden className="size-[14px] shrink-0" />
          Montant et jour de la banque : ils ne se modifient pas.
        </p>
      )}
      {props.sharing}
      <div className="space-y-2">
        <div className={SETTING_GROUP_CLASS}>
          <LabelField {...props.label} />
          {props.receipt && <ReceiptFieldIfOn {...props.receipt} />}
          {/* Adding an expense (#398): who shares it, or my part of what
              someone else paid, kept until « Ajouter ». */}
          {props.share && <AddShareRow share={props.share} />}
          {!props.monthly && (
            <>
              <SettingsRows {...props.settings} />
              <NoteRow
                id={id}
                note={props.note}
                onChange={props.onNoteChange}
              />
            </>
          )}
        </div>
        {props.label.error && <FieldError>{props.label.error}</FieldError>}
        {props.share && <AddShareError share={props.share} />}
      </div>
      {props.restore && <RestoreBank {...props.restore} />}
      {props.editRows}
      {props.onDelete && <ManualDelete onDelete={props.onDelete} />}
    </div>
  )
}
