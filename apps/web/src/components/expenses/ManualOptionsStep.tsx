import {
  Button,
  FieldError,
  Input,
  SETTING_GROUP_CLASS,
  SettingRow,
  SettingSwitchRow,
  Textarea,
  useIsMobile,
} from '@capi/ui'
import {
  FlagIcon,
  HandCoinsIcon,
  LockIcon,
  ReceiptTextIcon,
  ZapIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { TransactionDto } from '#/api/types.gen'
import { ReceiptFieldIfOn } from '#/components/documents'
import { FormSheetMoreActions } from '#/components/sheets'
import { formatCalendarDate, formatCents } from '#/lib/money'
import { LABEL_MAX, NOTE_MAX } from './manual-steps'

const GROUP_TITLE =
  'text-muted-foreground px-1 text-xs font-semibold tracking-wide uppercase'

/** The label: typed, or the bank's. */
function LabelField({
  id,
  bankLabel,
  label,
  onChange,
  error,
  placeholder,
}: {
  id: string
  /** A bank row's label, shown, never changed. */
  bankLabel: string | null
  label: string
  onChange: (label: string) => void
  /** Its error, once shown. */
  error: string | null
  placeholder: string
}) {
  const isMobile = useIsMobile()
  return (
    <div className="space-y-2">
      <label htmlFor={`${id}-label`} className={`${GROUP_TITLE} block`}>
        {bankLabel !== null ? 'Libellé de la banque' : 'Libellé'}
      </label>
      {bankLabel !== null ? (
        <p
          id={`${id}-label`}
          className="bg-muted/40 rounded-md px-3 py-2.5 text-[16px] break-words"
        >
          {bankLabel}
        </p>
      ) : (
        <>
          <Input
            id={`${id}-label`}
            className="h-11 text-[16px]"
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
          {error && <FieldError>{error}</FieldError>}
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
  paidBy: { name: string; partCents: number } | null
  /** Who shares it, when someone does. */
  sharedNames: string | null
  invalid: boolean
  showError: boolean
  onOpen: (detour: 'mine' | 'share') => void
}

function AddShareRows({ share }: { share: AddShare }) {
  const { paidBy, invalid } = share
  return (
    <div className="space-y-2">
      <p className={GROUP_TITLE}>Partage</p>
      <div className={SETTING_GROUP_CLASS}>
        {paidBy ? (
          <SettingRow
            icon={ReceiptTextIcon}
            label={`Je dois à ${paidBy.name}`}
            value={formatCents(paidBy.partCents)}
            aria-invalid={invalid || undefined}
            onClick={() => share.onOpen('mine')}
          />
        ) : (
          <SettingRow
            icon={HandCoinsIcon}
            label="J’ai payé pour quelqu’un"
            // No « Non »: it would be cut beside the label (#409).
            value={share.sharedNames ?? undefined}
            aria-invalid={invalid || undefined}
            onClick={() => share.onOpen('share')}
          />
        )}
      </div>
      {share.showError && invalid && (
        <FieldError>
          {paidBy
            ? 'Ma part doit être entre 0 et l’addition.'
            : 'Les parts dépassent la dépense.'}
        </FieldError>
      )}
    </div>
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
  return (
    <div className="space-y-2">
      <p className={GROUP_TITLE}>Réglages</p>
      <div className={SETTING_GROUP_CLASS}>
        <SettingSwitchRow
          icon={ZapIcon}
          label="Exceptionnelle"
          checked={isOneOff}
          onCheckedChange={onOneOffChange}
        />
        {needsReview && (
          <SettingSwitchRow
            icon={FlagIcon}
            label="À revoir"
            checked={needsReview.checked}
            onCheckedChange={needsReview.onChange}
          />
        )}
      </div>
      <p className="text-muted-foreground px-1 text-xs">
        Exceptionnelle : hors des moyennes et des abonnements.
      </p>
    </div>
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
      <Button type="button" variant="danger" outline onClick={onDelete}>
        Supprimer l’opération
      </Button>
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
  /** An edit's own rows (split, share, repayment…). */
  editRows: ReactNode
  settings: Parameters<typeof SettingsRows>[0]
  note: string
  onNoteChange: (note: string) => void
  /** One entered by hand: its delete. */
  onDelete: (() => void) | null
}

/**
 * « Options »: the receipt, the label, « Partage », what only an edit has,
 * one-off, the note.
 */
export function ManualOptionsStep(props: ManualOptionsStepProps) {
  const { id } = props
  return (
    <div
      data-sheet-scroll=""
      className="min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pt-4 pb-6"
    >
      {props.recap}
      {props.bankLocked && (
        // Said once, where an imported row's edit opens (#398).
        <p className="text-muted-foreground -mt-3 flex items-center justify-center gap-1.5 text-center text-xs">
          <LockIcon aria-hidden className="size-[14px] shrink-0" />
          Montant et jour de la banque : ils ne se modifient pas.
        </p>
      )}
      {props.receipt && <ReceiptFieldIfOn {...props.receipt} />}
      <LabelField {...props.label} />
      {props.restore && <RestoreBank {...props.restore} />}
      {/* Adding an expense (#398): who shares it, or my part of what
          someone else paid, kept until « Ajouter ». */}
      {props.share && <AddShareRows share={props.share} />}
      {props.editRows}
      <SettingsRows {...props.settings} />
      <div className="space-y-2">
        <label htmlFor={`${id}-note`} className={`${GROUP_TITLE} block`}>
          Note
        </label>
        <Textarea
          id={`${id}-note`}
          rows={2}
          maxLength={NOTE_MAX}
          placeholder="Facultatif"
          value={props.note}
          onChange={(event) => props.onNoteChange(event.target.value)}
        />
      </div>
      {props.onDelete && <ManualDelete onDelete={props.onDelete} />}
    </div>
  )
}
