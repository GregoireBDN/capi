import { CategoryIcon, cn } from '@capi/ui'
import { ArrowRightIcon, CalendarClockIcon, CheckIcon } from 'lucide-react'
import { useState } from 'react'
import type { RepaymentContactDto, RepaymentOptionsDto } from '#/api/types.gen'
import { centsToInput } from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import { ContactAvatar } from './ContactAvatar'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'
import { shortDay } from './format'
import { amountOf, lineError } from '@capi/shared/repayment-form'
import type { RepaymentForm } from './repayment-form'

type RepaymentLine = RepaymentForm['lines'][number]

const ROW_FOCUS =
  'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'

/**
 * One person of « Je rembourse » (#1261, the owner's « Une carte par
 * personne »): what is owed beside the name; open, it goes down with each
 * tick (« 60 € → 15 € ») and their lines follow.
 */
export function RepaymentPerson({
  contact,
  direction,
  form,
  onOpen,
}: {
  contact: RepaymentContactDto
  direction: RepaymentOptionsDto['direction']
  /** The ticks when this person is the one open. */
  form: RepaymentForm | null
  onOpen: () => void
}) {
  return (
    <li className="card-surface rounded-card">
      <button
        type="button"
        aria-expanded={form !== null}
        onClick={onOpen}
        className={cn(
          'rounded-card flex min-h-[72px] w-full items-center gap-3 px-3.5 py-2.5 text-left',
          ROW_FOCUS,
        )}
      >
        <ContactAvatar
          name={contact.name}
          className="size-[44px] text-[17px]"
        />
        <span className="min-w-0 flex-1 truncate text-[1rem] font-bold">
          {contact.name}
        </span>
        <Owed
          cents={contact.owedCents}
          paidCents={form?.openCents ?? 0}
          tone={direction === 'i_owe' ? OWE_TONE : OWED_TONE}
        />
      </button>
      {form && form.lines.length > 0 && (
        <ul className="px-1.5 pb-1.5">
          {form.lines.map((line) => (
            <LineRow key={line.key} line={line} form={form} />
          ))}
        </ul>
      )}
    </li>
  )
}

/** What is owed, before and after what is ticked. */
function Owed({
  cents,
  paidCents,
  tone,
}: {
  cents: number
  paidCents: number
  tone: string
}) {
  const left = Math.max(0, cents - paidCents)
  return (
    <span className="flex shrink-0 items-center gap-1.5 font-semibold tabular-nums">
      {paidCents > 0 && (
        <>
          <s className="text-muted-foreground text-sm font-medium max-[359px]:hidden">
            {shortCents(cents)}
          </s>
          <ArrowRightIcon
            aria-label="puis"
            className="text-muted-foreground size-4 max-[359px]:hidden"
          />
        </>
      )}
      <span
        className={cn(
          'flex items-center gap-1',
          left > 0 ? tone : paidCents > 0 ? OWED_TONE : 'text-muted-foreground',
        )}
      >
        {left === 0 && paidCents > 0 && (
          <CheckIcon aria-hidden className="size-4" strokeWidth={3} />
        )}
        {shortCents(left)}
      </span>
    </span>
  )
}

/** A line to tick; ticked, a tap on its amount pays only a part of it. */
function LineRow({ line, form }: { line: RepaymentLine; form: RepaymentForm }) {
  const on = form.ticks.checked.has(line.key)
  const cents = on ? amountOf(line, form.ticks) : line.leftCents
  const wrong = lineError(line, form.ticks)
  const partial = on && cents !== line.leftCents
  return (
    <li className="relative flex min-h-12 items-center gap-2 py-1.5 pr-2 pl-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={on}
        aria-label={`${line.label}, ${shortDay(line.date)}, ${shortCents(line.leftCents)}`}
        onClick={() => form.toggle(line.key)}
        // The whole row is its target; the amount sits above it.
        className={cn(
          'flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left outline-none',
          'after:absolute after:inset-0 after:rounded-lg',
          'focus-visible:after:ring-ring focus-visible:after:ring-2',
        )}
      >
        <CategoryIcon icon={line.icon} color={line.color} />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block truncate text-sm font-medium',
              !on && 'text-muted-foreground',
            )}
          >
            {line.label}
          </span>
          <span
            className={cn(
              'flex items-center gap-1 text-xs whitespace-nowrap',
              wrong ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {line.charge && (
              <CalendarClockIcon aria-label="Prévu" className="size-3.5" />
            )}
            {partial
              ? `sur ${shortCents(line.leftCents)}`
              : shortDay(line.date)}
          </span>
        </span>
      </button>
      <LineAmount line={line} form={form} />
      <span
        aria-hidden
        className={cn(
          'grid size-[28px] shrink-0 place-items-center rounded-full',
          on
            ? 'bg-primary text-primary-foreground'
            : 'shadow-[inset_0_0_0_1.5px_oklch(from_var(--foreground)_l_c_h/35%)]',
        )}
      >
        {on && (
          <CheckIcon
            className="size-[17px] translate-y-[2.083%]"
            strokeWidth={3}
          />
        )}
      </span>
    </li>
  )
}

function LineAmount({
  line,
  form,
}: {
  line: RepaymentLine
  form: RepaymentForm
}) {
  const [typing, setTyping] = useState(false)
  const on = form.ticks.checked.has(line.key)
  const cents = on ? amountOf(line, form.ticks) : line.leftCents
  const wrong = lineError(line, form.ticks)
  // Unticked, or a charge to come (paid whole): only said.
  if (!on || line.charge) {
    return (
      <span
        className={cn(
          'shrink-0 px-2.5 text-sm font-semibold tabular-nums',
          !on && 'text-muted-foreground',
        )}
      >
        {shortCents(line.leftCents)}
      </span>
    )
  }
  // An amount refused stays in its field, to be put right.
  if (typing || wrong) {
    return (
      <AmountField
        autoFocus={typing}
        aria-label={`Montant pour ${line.label}`}
        groupClassName="relative z-1 w-[5rem] shrink-0"
        className="text-right"
        aria-invalid={wrong || undefined}
        value={form.ticks.texts[line.key] ?? centsToInput(line.leftCents)}
        onValueChange={(text) => form.type(line.key, text)}
        onBlur={() => setTyping(false)}
      />
    )
  }
  return (
    <button
      type="button"
      aria-label={`Changer le montant pour ${line.label}`}
      onClick={() => setTyping(true)}
      className={cn(
        'bg-glass-fill hover:bg-foreground/10 relative z-1 h-8 shrink-0 rounded-full px-2.5 text-sm font-semibold tabular-nums',
        ROW_FOCUS,
      )}
    >
      {shortCents(cents ?? 0)}
    </button>
  )
}
