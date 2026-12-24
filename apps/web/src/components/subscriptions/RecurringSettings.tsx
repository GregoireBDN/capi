import {
  categoryIconComponent,
  FieldError,
  SETTING_GROUP_CLASS,
  SettingDisc,
  SettingRow,
  SettingSwitchRow,
} from '@capi/ui'
import {
  CalendarCheckIcon,
  ClockIcon,
  LayoutGridIcon,
  PencilLineIcon,
  StickyNoteIcon,
  TagIcon,
} from 'lucide-react'
import type { CategoryDto, RecurringItemDto } from '#/api/types.gen'
import { CADENCE_RHYTHMS } from '@capi/shared/recurring'
import { NAME_MAX, NOTES_MAX } from './recurring-editor-props'
import type { RecurringDraft } from '@capi/shared/recurring-draft'
import { SECTION_LABELS } from '@capi/shared/recurring'
import { SECTION_COLORS } from './SectionChoice'

const FIELD_ROW =
  'focus-within:bg-muted/40 flex min-h-[56px] items-center gap-3 px-3 text-[16px] transition-colors'
const FIELD_INPUT =
  'placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent py-3 outline-none'

/** Under 360px a value goes whole under its label, never cut. */
const WHOLE_VALUE =
  'max-[359px]:[&_[data-slot=setting-value]]:basis-auto max-[359px]:[&_[data-slot=setting-value]]:text-left'

/** « Chaque mois », or « 24 mois d'avance » once prepaid. */
function rhythmText(draft: RecurringDraft): string {
  return draft.termMonths === null
    ? CADENCE_RHYTHMS[draft.cadence]
    : `${draft.termMonths} mois d’avance`
}

/**
 * The settings of a recurring item (#1253): one white card, a row each. The
 * name and the note are typed in place; the others open their screen.
 */
export function RecurringSettings({
  id,
  item,
  draft,
  category,
  nameError,
  onChange,
  onOpen,
}: {
  id: string
  item: RecurringItemDto
  draft: RecurringDraft
  category: CategoryDto | undefined
  nameError: string | null
  onChange: (patch: Partial<RecurringDraft>) => void
  onOpen: (screen: 'category' | 'section' | 'rhythm') => void
}) {
  const debit = item.direction === 'debit'
  // Only a monthly or weekly charge is created on its day (#661, #967).
  const canExpect =
    draft.termMonths === null &&
    (draft.cadence === 'monthly' || draft.cadence === 'weekly')
  return (
    <div className="space-y-2">
      <div className={SETTING_GROUP_CLASS}>
        <div className={FIELD_ROW}>
          <SettingDisc icon={PencilLineIcon} color="var(--chart-1)" />
          <label htmlFor={`${id}-name`}>Nom</label>
          <input
            id={`${id}-name`}
            className={`${FIELD_INPUT} text-right`}
            autoComplete="off"
            enterKeyHint="done"
            maxLength={NAME_MAX}
            value={draft.name}
            aria-invalid={nameError !== null}
            aria-describedby={nameError ? `${id}-name-error` : undefined}
            onChange={(event) => onChange({ name: event.target.value })}
          />
        </div>
        <SettingRow
          className={WHOLE_VALUE}
          icon={category ? categoryIconComponent(category.icon) : TagIcon}
          color={category?.color ?? undefined}
          label="Catégorie"
          value={category?.name ?? 'Aucune'}
          onClick={() => onOpen('category')}
        />
        {debit && (
          <SettingRow
            className={WHOLE_VALUE}
            icon={LayoutGridIcon}
            color={SECTION_COLORS[draft.section]}
            label="Rangé dans"
            value={SECTION_LABELS[draft.section]}
            onClick={() => onOpen('section')}
          />
        )}
        <SettingRow
          className={WHOLE_VALUE}
          icon={ClockIcon}
          color="var(--chart-4)"
          label="Rythme"
          value={rhythmText(draft)}
          onClick={() => onOpen('rhythm')}
        />
        {canExpect && (
          <SettingSwitchRow
            icon={CalendarCheckIcon}
            color="var(--chart-2)"
            label="Noter à l’avance"
            checked={draft.createsExpected}
            onCheckedChange={(createsExpected) => onChange({ createsExpected })}
          />
        )}
        <div className={FIELD_ROW}>
          <SettingDisc icon={StickyNoteIcon} color="var(--chart-5)" />
          <textarea
            id={`${id}-notes`}
            aria-label="Notes"
            rows={1}
            maxLength={NOTES_MAX}
            placeholder="Note"
            value={draft.notes}
            onChange={(event) => onChange({ notes: event.target.value })}
            className={`${FIELD_INPUT} field-sizing-content max-h-[160px] resize-none`}
          />
        </div>
      </div>
      {nameError && (
        <FieldError id={`${id}-name-error`} className="px-1">
          {nameError}
        </FieldError>
      )}
    </div>
  )
}
