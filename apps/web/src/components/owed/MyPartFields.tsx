import { cn } from '@capi/ui'
import { UserIcon, UsersIcon } from 'lucide-react'
import { useId } from 'react'
import { centsToInput } from '@capi/shared/amounts'
import { formatCents } from '@capi/shared/money'
import { AmountCard, BigAmountField, StepDisc } from '#/components/amount'
import { ContactAvatar } from './ContactAvatar'
import { myPartCents } from '@capi/shared/shares'
import type { StepKeys } from '@capi/shared/step-keys'

/** Half the bill, the default, to a big table. */
const PEOPLE_MIN = 2
const PEOPLE_MAX = 20
/** Faces on the row at most, « +3 » included. */
const FACES_MAX = 4

interface MyPartFieldsProps {
  billCents: number
  payerName: string
  /** How many share the bill, me included; null once my part is typed. */
  people: number | null
  onPeopleChange: (people: number | null) => void
  typed: string
  onTypedChange: (typed: string) => void
}

/** A tile of the row of faces: as large as four of them leave room for. */
const FACE =
  'grid size-[min(48px,calc((100cqi-156px)/4))] shrink-0 place-items-center rounded-full text-[17px] font-semibold [&_svg]:size-[50%]'
const FACE_OTHER = cn(FACE, 'bg-foreground/10 text-muted-foreground')

/** Me in orange (I owe), who paid, one more, then « +3 ». */
function Faces({ payerName, count }: { payerName: string; count: number }) {
  const others = count - 2
  const shown = count <= FACES_MAX ? others : FACES_MAX - 3
  return (
    <span aria-hidden className="flex gap-[4px]">
      <span className={cn(FACE, 'bg-orange-500 text-white')}>
        <UserIcon />
      </span>
      <ContactAvatar name={payerName} className={FACE} />
      {Array.from({ length: shown }, (_, index) => (
        <span key={index} className={FACE_OTHER}>
          <UserIcon />
        </span>
      ))}
      {others > shown && <span className={FACE_OTHER}>+{others - shown}</span>}
    </span>
  )
}

/**
 * « Ma part » of an expense someone else paid (#394, #1270): one white card
 * with my part as its big figure, typed over, then the faces of who shares
 * the bill between − and + (#1691). Controlled: the « + » flow (#398) keeps
 * `people` (null once a part is typed; « Parts égales » goes back) and the
 * text typed.
 */
export function MyPartFields({
  billCents,
  payerName,
  people,
  onPeopleChange,
  typed,
  onTypedChange,
}: MyPartFieldsProps) {
  const id = useId()
  const count = people ?? PEOPLE_MIN
  const mine = myPartCents(billCents, people, typed)
  const shown = people === null ? typed : mine > 0 ? centsToInput(mine) : ''
  const over = mine > billCents
  const keys: StepKeys = {
    less: { label: 'Une personne de moins', off: count <= PEOPLE_MIN },
    more: { label: 'Une personne de plus', off: count >= PEOPLE_MAX },
    onStep: (by) => onPeopleChange(count + by),
  }
  return (
    <AmountCard
      id={id}
      note={`sur ${formatCents(billCents)}`}
      error={over ? 'plus que l’addition' : null}
      below={
        // The faces, or the way back to them: the card never moves.
        <div className="flex h-[92px] flex-col items-center justify-end gap-2">
          {people === null ? (
            <button
              type="button"
              onClick={() => onPeopleChange(PEOPLE_MIN)}
              className="text-primary flex min-h-[48px] cursor-pointer items-center gap-2 px-3 text-[16px] font-semibold"
            >
              <UsersIcon aria-hidden className="size-[20px]" />
              Parts égales
            </button>
          ) : (
            <>
              <div
                role="group"
                aria-label="On était combien ?"
                className="flex items-center gap-[14px] max-[359px]:gap-[8px]"
              >
                <StepDisc by={-1} {...keys} />
                <Faces payerName={payerName} count={count} />
                <StepDisc by={1} {...keys} />
              </div>
              <span aria-live="polite" className="text-[15px] font-semibold">
                {count} personnes
              </span>
            </>
          )}
        </div>
      }
    >
      <BigAmountField
        id={id}
        label="Ma part"
        value={shown}
        error={over}
        onValueChange={(next) => {
          onPeopleChange(null)
          onTypedChange(next)
        }}
      />
    </AmountCard>
  )
}
