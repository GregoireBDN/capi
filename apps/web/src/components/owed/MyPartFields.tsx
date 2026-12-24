import { cn } from '@capi/ui'
import {
  MinusIcon,
  PencilIcon,
  PlusIcon,
  UserIcon,
  UsersIcon,
} from 'lucide-react'
import { useId, useRef } from 'react'
import { centsToInput, typedAmount } from '@capi/shared/amounts'
import { formatCents } from '@capi/shared/money'
import { ContactAvatar } from './ContactAvatar'
import { myPartCents } from '@capi/shared/shares'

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

/** My part, as wide as its text (a hidden copy sizes it), of the bill. */
function PartAmount({
  billCents,
  people,
  onPeopleChange,
  typed,
  onTypedChange,
}: MyPartFieldsProps) {
  const id = useId()
  const ref = useRef<HTMLInputElement>(null)
  const mine = myPartCents(billCents, people, typed)
  const text = people === null ? typed : mine > 0 ? centsToInput(mine) : ''
  const over = mine > billCents
  return (
    <div className="text-center">
      <label htmlFor={id} className="sr-only">
        Ma part
      </label>
      <div
        className={cn(
          'relative inline-flex items-baseline justify-center gap-[0.2em] leading-tight font-semibold tabular-nums',
          'text-[min(3rem,15cqi)]',
          over && 'text-destructive',
        )}
      >
        <span className="grid">
          <span
            aria-hidden
            className="invisible col-start-1 row-start-1 px-0.5 whitespace-pre"
          >
            {text || '0'}
          </span>
          <input
            ref={ref}
            id={id}
            size={1}
            autoComplete="off"
            placeholder="0"
            inputMode="decimal"
            enterKeyHint="done"
            aria-invalid={over || undefined}
            value={text}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => {
              const next = typedAmount(event.target.value)
              if (next === null) return
              onPeopleChange(null)
              onTypedChange(next)
            }}
            className="placeholder:text-muted-foreground focus:border-primary col-start-1 row-start-1 w-0 min-w-full border-b-2 border-transparent bg-transparent text-center outline-none"
          />
        </span>
        <span aria-hidden>€</span>
        <button
          type="button"
          aria-label="Taper ma part"
          onClick={() => ref.current?.focus()}
          className="bg-muted text-muted-foreground absolute top-1/2 left-full ml-3 grid size-[32px] -translate-y-1/2 place-items-center rounded-full touch-hitbox"
        >
          <PencilIcon aria-hidden className="size-[16px]" />
        </button>
      </div>
      <p
        className={cn(
          'text-[15px]',
          over ? 'text-destructive' : 'text-muted-foreground',
        )}
        aria-live="polite"
      >
        {over ? 'plus que l’addition' : `sur ${formatCents(billCents)}`}
      </p>
    </div>
  )
}

/** A tile of the row of faces: as large as four of them leave room for. */
const FACE =
  'grid size-[min(48px,13cqi)] shrink-0 place-items-center rounded-full text-[17px] font-semibold [&_svg]:size-[50%]'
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

const STEP_KEY =
  'card-surface text-primary focus-visible:ring-ring/50 grid size-[48px] shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px] disabled:opacity-40 [&_svg]:size-[22px]'

/**
 * « Ma part » of an expense someone else paid (#394, #1270): my part large,
 * typed over with the pencil, then − and + around the faces of who shares
 * the bill. Controlled: the « + » flow (#398) keeps `people` (null once a
 * part is typed; « Parts égales » goes back) and the text typed.
 */
export function MyPartFields(props: MyPartFieldsProps) {
  const { people, onPeopleChange, payerName } = props
  const count = people ?? PEOPLE_MIN
  return (
    <div className="space-y-6">
      <PartAmount {...props} />
      {people === null ? (
        <button
          type="button"
          onClick={() => onPeopleChange(PEOPLE_MIN)}
          className="text-primary mx-auto flex min-h-[48px] items-center gap-2 px-3 text-[16px] font-semibold"
        >
          <UsersIcon aria-hidden className="size-[20px]" />
          Parts égales
        </button>
      ) : (
        <div
          role="group"
          aria-label="On était combien ?"
          className="flex items-start justify-between gap-2"
        >
          <button
            type="button"
            aria-label="Une personne de moins"
            disabled={count <= PEOPLE_MIN}
            onClick={() => onPeopleChange(count - 1)}
            className={STEP_KEY}
          >
            <MinusIcon aria-hidden />
          </button>
          <div className="flex flex-col items-center gap-2">
            <Faces payerName={payerName} count={count} />
            <span aria-live="polite" className="text-[15px] font-semibold">
              {count} personnes
            </span>
          </div>
          <button
            type="button"
            aria-label="Une personne de plus"
            disabled={count >= PEOPLE_MAX}
            onClick={() => onPeopleChange(count + 1)}
            className={STEP_KEY}
          >
            <PlusIcon aria-hidden />
          </button>
        </div>
      )}
    </div>
  )
}
