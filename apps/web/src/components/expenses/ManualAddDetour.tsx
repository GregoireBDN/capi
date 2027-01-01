import { Button, cn, PANEL_FIRST_ROW } from '@capi/ui'
import { CheckIcon } from 'lucide-react'
import {
  MyPartFields,
  PeoplePicker,
  RepeatChoice,
  ShareFields,
} from '#/components/owed'
import type { Repeat } from '#/components/owed'
import {
  CardBackContext,
  FORM_SHEET_KEY,
  FormSheetFooter,
} from '#/components/sheets'
import type { AddDetour } from './manual-steps'
import { byAfter } from '@capi/shared/category-sharing'
import type { Sharing } from '@capi/shared/category-sharing'
import type { Person, ShareDraft } from '@capi/shared/shares'

/** What scrolls under a screen's bar. */
const DETOUR_BODY =
  '@container min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pt-3 pb-6'

type Contacts = Parameters<typeof PeoplePicker>[0]['contacts']

/**
 * « Ma part » of what someone else paid: how many we were, or typed, and
 * whether it comes back every month (#1027).
 */
interface Part {
  payer: Person | null
  partPeople: number | null
  setPartPeople: (people: number | null) => void
  partTyped: string
  setPartTyped: (typed: string) => void
  repeat: Repeat
  date: string
  cents: number
}

/** My part of the bill someone else paid, above « Valider » (#1270). */
function MyPartScreen({
  payer,
  billCents,
  part,
  onDone,
}: {
  payer: Person
  billCents: number
  part: Part
  onDone: () => void
}) {
  return (
    <>
      <div
        data-sheet-scroll=""
        className={cn(DETOUR_BODY, 'space-y-4', PANEL_FIRST_ROW)}
      >
        <CardBackContext
          value={{ onBack: onDone, backLabel: 'Retour aux options' }}
        >
          <MyPartFields
            billCents={billCents}
            payerName={payer.name}
            people={part.partPeople}
            onPeopleChange={part.setPartPeople}
            typed={part.partTyped}
            onTypedChange={part.setPartTyped}
          />
        </CardBackContext>
        <RepeatChoice repeat={part.repeat} date={part.date} />
      </div>
      <FormSheetFooter>
        <Button
          type="button"
          disabled={part.cents <= 0 || part.cents > billCents}
          className={FORM_SHEET_KEY}
          onClick={onDone}
        >
          <CheckIcon aria-hidden strokeWidth={2.6} />
          Valider
        </Button>
      </FormSheetFooter>
    </>
  )
}

interface ManualAddDetourProps {
  detour: AddDetour
  contacts: Contacts
  totalCents: number
  /** My part of what someone else paid. */
  myPart: number
  date: string
  /** Who shares it now, whoever decided (#1879). */
  split: Sharing
  flow: Omit<Part, 'date' | 'cents'> & {
    setPayer: (person: Person) => void
    setDetour: (detour: null) => void
    setShare: (share: ShareDraft) => void
    setJustForMe: (mine: boolean) => void
  }
}

/** A screen of adding an expense: who paid, who shares it, my part. */
export function ManualAddDetour({
  detour,
  contacts,
  totalCents,
  myPart,
  date,
  split,
  flow,
}: ManualAddDetourProps) {
  const { payer } = flow
  if (detour === 'mine' && payer) {
    return (
      <MyPartScreen
        payer={payer}
        billCents={totalCents}
        part={{ ...flow, date, cents: myPart }}
        onDone={() => flow.setDetour(null)}
      />
    )
  }
  return (
    <div data-sheet-scroll="" className={cn(DETOUR_BODY, 'space-y-4')}>
      {detour === 'payer' && (
        <PeoplePicker
          single
          labelHidden
          label="Qui a payé ?"
          contacts={contacts}
          chosen={payer ? [payer] : []}
          onPick={(person) => {
            flow.setPayer(person)
            flow.setDetour(null)
          }}
        />
      )}
      {detour === 'share' && (
        <ShareFields
          totalCents={totalCents}
          draft={split.share}
          onChange={(share) => {
            flow.setShare(share)
            flow.setJustForMe(byAfter(share, split.usual) === 'mine')
          }}
          contacts={contacts}
        />
      )}
    </div>
  )
}
