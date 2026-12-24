import {
  Button,
  OptionRow,
  SegmentedControl,
  SegmentedControlItem,
} from '@capi/ui'
import { CheckIcon } from 'lucide-react'
import type { ContactDto } from '#/api/types.gen'
import { AmountField } from '#/components/amount'
import {
  FORM_SHEET_KEY,
  FormSheetFooter,
  SheetScroll,
} from '#/components/sheets'
import { shareWrong } from '@capi/shared/new-subscription'
import type { NewSubscription } from './use-new-subscription'

/** « Partager » : a contact, then half or a fixed amount of each charge. */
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
  const { contactId, shareHow, shareAmount } = draft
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
          {contacts.map((contact) => (
            <OptionRow
              key={contact.id}
              tone="tint"
              selected={contactId === contact.id}
              label={contact.name}
              onClick={() => onChange({ contactId: contact.id })}
            />
          ))}
        </div>
        {contactId !== '' && (
          <div className="card-surface rounded-card space-y-3 p-3">
            <SegmentedControl
              aria-label="Sa part"
              value={shareHow}
              onValueChange={(how) => onChange({ shareHow: how })}
              fullWidth
            >
              <SegmentedControlItem value="amount">
                Montant
              </SegmentedControlItem>
              <SegmentedControlItem value="half">Moitié</SegmentedControlItem>
            </SegmentedControl>
            {shareHow === 'amount' && (
              <AmountField
                placeholder="0,00"
                aria-label="Sa part de chaque prélèvement"
                className="text-right"
                value={shareAmount}
                onValueChange={(amount) => onChange({ shareAmount: amount })}
                aria-invalid={shareAmount !== '' && wrong}
              />
            )}
          </div>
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
