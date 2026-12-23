import { cn } from '@capi/ui'
import {
  MyPartFields,
  owedText,
  PeoplePicker,
  RepeatChoice,
  ShareFields,
} from '#/components/owed'
import type { Person, Repeat, ShareDraft } from '#/components/owed'
import { formatCents } from '#/lib/money'
import type { AddDetour } from './manual-steps'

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

/** My part of the bill someone else paid, and what I owe them. */
function MyPartScreen({
  payer,
  billCents,
  part,
}: {
  payer: Person
  billCents: number
  part: Part
}) {
  const over = part.cents > billCents
  return (
    <>
      <p className="text-muted-foreground text-center text-sm">
        Addition de {formatCents(billCents)} payée par {payer.name}
      </p>
      <MyPartFields
        billCents={billCents}
        people={part.partPeople}
        onPeopleChange={part.setPartPeople}
        typed={part.partTyped}
        onTypedChange={part.setPartTyped}
      />
      <RepeatChoice repeat={part.repeat} date={part.date} />
      <div
        aria-live="polite"
        className={cn(
          'flex min-h-11 items-center justify-between gap-3 rounded-md px-3',
          over ? 'bg-destructive/10' : 'card-surface',
        )}
      >
        <span className="font-semibold break-normal">
          Je dois à {payer.name}
        </span>
        <span
          className={cn(
            'font-semibold whitespace-nowrap tabular-nums',
            over && 'text-destructive',
          )}
        >
          {over
            ? 'plus que l’addition'
            : owedText(part.cents, part.repeat.monthly)}
        </span>
      </div>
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
  flow: Omit<Part, 'date' | 'cents'> & {
    setPayer: (person: Person) => void
    setDetour: (detour: null) => void
    share: ShareDraft
    setShare: (share: ShareDraft) => void
  }
}

/** A screen of adding an expense: who paid, who shares it, my part. */
export function ManualAddDetour({
  detour,
  contacts,
  totalCents,
  myPart,
  date,
  flow,
}: ManualAddDetourProps) {
  const { payer } = flow
  return (
    <div
      data-sheet-scroll=""
      className="@container min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pt-3 pb-6"
    >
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
          draft={flow.share}
          onChange={flow.setShare}
          contacts={contacts}
        />
      )}
      {detour === 'mine' && payer && (
        <MyPartScreen
          payer={payer}
          billCents={totalCents}
          part={{ ...flow, date, cents: myPart }}
        />
      )}
    </div>
  )
}
