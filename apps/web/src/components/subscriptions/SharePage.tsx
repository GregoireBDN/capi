import { Button, OptionRow } from '@capi/ui'
import { CheckIcon } from 'lucide-react'
import type { ContactDto } from '#/api/types.gen'
import { ChargePartFields } from '#/components/owed'
import {
  FORM_SHEET_KEY,
  FormSheetFooter,
  SheetScroll,
} from '#/components/sheets'
import { parseEurosToCents } from '@capi/shared/amounts'
import { usualPart } from '@capi/shared/charge-part'
import { shareWrong } from '@capi/shared/new-subscription'
import type { NewSubscription } from './use-new-subscription'

/**
 * « Partager »: a contact, then a percentage (their usual one first, #1879)
 * or a fixed amount of each charge.
 */
export function SharePage({
  draft,
  contacts,
  onChange,
  onDone,
}: {
  draft: NewSubscription
  contacts: readonly ContactDto[]
  onChange: (patch: Partial<NewSubscription>) => void
  onDone: () => void
}) {
  const { contactId, part } = draft
  const contact = contacts.find(({ id }) => id === contactId)
  const wrong = shareWrong(draft)
  return (
    <>
      <SheetScroll className="space-y-4 px-4 pt-1 pb-3">
        <div
          role="radiogroup"
          aria-label="Avec qui"
          className="card-surface rounded-card overflow-hidden py-1.5"
        >
          <OptionRow
            tone="tint"
            selected={contactId === ''}
            label="Personne"
            onClick={() => onChange({ contactId: '' })}
          />
          {contacts.map(({ id, name, usualShareBps }) => (
            <OptionRow
              key={id}
              tone="tint"
              selected={contactId === id}
              label={name}
              onClick={() =>
                onChange({
                  contactId: id,
                  part: usualPart(usualShareBps),
                })
              }
            />
          ))}
        </div>
        {contact && (
          <ChargePartFields
            name={contact.name}
            chargeCents={parseEurosToCents(draft.amount) ?? 0}
            each="prélèvement"
            part={part}
            invalid={part.amount !== '' && wrong}
            onChange={(next) => onChange({ part: next })}
          />
        )}
      </SheetScroll>
      <FormSheetFooter>
        <Button
          type="button"
          className={FORM_SHEET_KEY}
          disabled={wrong}
          onClick={onDone}
        >
          <CheckIcon aria-hidden strokeWidth={2.6} />
          Valider
        </Button>
      </FormSheetFooter>
    </>
  )
}
