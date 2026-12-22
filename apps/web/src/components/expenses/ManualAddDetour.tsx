import { cn } from '@capi/ui'
import { MyPartFields, PeoplePicker, ShareFields } from '#/components/owed'
import type { Person, ShareDraft } from '#/components/owed'
import { formatCents } from '#/lib/money'
import type { AddDetour } from './manual-steps'

type Contacts = Parameters<typeof PeoplePicker>[0]['contacts']

/** « Ma part » of what someone else paid: how many we were, or typed. */
interface MyPart {
  people: number | null
  onPeopleChange: (people: number | null) => void
  typed: string
  onTypedChange: (typed: string) => void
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
  part: MyPart
}) {
  const over = part.cents > billCents
  return (
    <>
      <p className="text-muted-foreground text-center text-sm">
        Addition de {formatCents(billCents)} payée par {payer.name}
      </p>
      <MyPartFields
        billCents={billCents}
        people={part.people}
        onPeopleChange={part.onPeopleChange}
        typed={part.typed}
        onTypedChange={part.onTypedChange}
      />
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
          {over ? 'plus que l’addition' : formatCents(part.cents)}
        </span>
      </div>
    </>
  )
}

interface ManualAddDetourProps {
  detour: AddDetour
  contacts: Contacts
  totalCents: number
  payer: Person | null
  onPayer: (person: Person) => void
  share: ShareDraft
  onShareChange: (share: ShareDraft) => void
  part: MyPart
}

/** A screen of adding an expense: who paid, who shares it, my part. */
export function ManualAddDetour({
  detour,
  contacts,
  totalCents,
  payer,
  onPayer,
  share,
  onShareChange,
  part,
}: ManualAddDetourProps) {
  return (
    <div
      data-sheet-scroll=""
      className="@container min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pt-3 pb-6"
    >
      {detour === 'payer' && (
        <PeoplePicker
          single
          label="Qui a payé ?"
          contacts={contacts}
          chosen={payer ? [payer] : []}
          onPick={onPayer}
        />
      )}
      {detour === 'share' && (
        <ShareFields
          totalCents={totalCents}
          draft={share}
          onChange={onShareChange}
          contacts={contacts}
        />
      )}
      {detour === 'mine' && payer && (
        <MyPartScreen payer={payer} billCents={totalCents} part={part} />
      )}
    </div>
  )
}
