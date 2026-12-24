import { Button, cn, SegmentedControl, SegmentedControlItem } from '@capi/ui'
import { XIcon } from 'lucide-react'
import type { ContactDto } from '#/api/types.gen'
import { centsToInput } from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import { formatCents } from '@capi/shared/money'
import { ContactAvatar } from './ContactAvatar'
import { PeoplePicker } from './PeoplePicker'
import { partsOf, samePerson } from '@capi/shared/shares'
import type { Person, ShareDraft } from '@capi/shared/shares'

/**
 * Who shares an expense and how (#359), controlled: the people (a list, a
 * second tap takes one out), one choice for everyone (« Moitié » with one
 * person, « Parts égales » with several, or « Montants » typed for each;
 * switching keeps the figures), each person removable, « Ma part » live.
 * A draft, adding an expense (#398) as editing one (#435, saved with ✓).
 */
export function ShareFields({
  totalCents,
  draft,
  onChange: change,
  contacts,
}: {
  totalCents: number
  draft: ShareDraft
  onChange: (draft: ShareDraft) => void
  contacts: readonly ContactDto[]
}) {
  const parts = partsOf(draft, totalCents)
  const others = parts.reduce<number>((sum, part) => sum + (part ?? 0), 0)
  const mine = totalCents - others
  const over = mine < 0
  /** The figures as shown, to keep them when switching to « Montants ». */
  const shownTexts = () =>
    parts.map((part, index) =>
      part !== null ? centsToInput(part) : (draft.texts[index] ?? ''),
    )

  const add = (person: Person) => {
    if (draft.people.some((p) => samePerson(p, person))) return
    const people = [...draft.people, person]
    change({
      people,
      mode:
        draft.mode === 'amount'
          ? 'amount'
          : people.length === 1
            ? 'half'
            : 'equal',
      texts: [...shownTexts(), ''],
    })
  }
  const remove = (index: number) => {
    const people = draft.people.filter((_, i) => i !== index)
    change({
      people,
      mode:
        draft.mode === 'amount'
          ? 'amount'
          : people.length === 1
            ? 'half'
            : 'equal',
      texts: shownTexts().filter((_, i) => i !== index),
    })
  }
  const single = draft.people.length === 1

  return (
    <div className="space-y-4">
      <PeoplePicker
        label="Avec qui ?"
        contacts={contacts}
        chosen={draft.people}
        onPick={add}
        onRemove={(person) =>
          remove(draft.people.findIndex((p) => samePerson(p, person)))
        }
      />
      {draft.people.length > 0 && (
        <>
          <SegmentedControl
            fullWidth
            aria-label="Comment partager"
            value={draft.mode === 'amount' ? 'amount' : 'even'}
            onValueChange={(value) => {
              if (value === 'amount') {
                change({ ...draft, mode: 'amount', texts: shownTexts() })
              } else {
                change({ ...draft, mode: single ? 'half' : 'equal' })
              }
            }}
          >
            <SegmentedControlItem value="even">
              {single ? 'Moitié' : 'Parts égales'}
            </SegmentedControlItem>
            <SegmentedControlItem value="amount">Montants</SegmentedControlItem>
          </SegmentedControl>
          <ul className="card-surface rounded-card space-y-1 py-1">
            {draft.people.map((person, index) => (
              <li
                key={person.contactId ?? person.name}
                className="flex min-h-11 items-center gap-3 py-1 pr-1 pl-3"
              >
                <ContactAvatar name={person.name} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {person.name}
                </span>
                {draft.mode === 'amount' ? (
                  <AmountField
                    aria-label={`Part de ${person.name}`}
                    groupClassName="w-[6.5rem]"
                    className="text-right"
                    value={draft.texts[index] ?? ''}
                    onValueChange={(text) =>
                      change({
                        ...draft,
                        texts: draft.texts.map((t, i) =>
                          i === index ? text : t,
                        ),
                      })
                    }
                  />
                ) : (
                  <span className="text-sm whitespace-nowrap tabular-nums">
                    {formatCents(parts[index] ?? 0)}
                  </span>
                )}
                <Button
                  type="button"
                  ghost
                  variant="secondary"
                  iconOnly
                  className="shrink-0"
                  aria-label={`Retirer ${person.name}`}
                  onClick={() => remove(index)}
                >
                  <XIcon aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
          {draft.mode === 'equal' && !single && (
            <p className="text-muted-foreground text-xs">
              {draft.people.length + 1} parts : l’arrondi reste sur votre part.
            </p>
          )}
        </>
      )}
      <div
        className={cn(
          'flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-md px-3 py-2',
          over ? 'bg-destructive/10' : 'card-surface',
        )}
        aria-live="polite"
      >
        <span className="font-semibold">Ma part</span>
        <span
          className={cn(
            'ml-auto font-semibold whitespace-nowrap tabular-nums',
            over && 'text-destructive',
          )}
        >
          {over
            ? `${formatCents(-mine)} de trop`
            : `${formatCents(mine)} sur ${formatCents(totalCents)}`}
        </span>
      </div>
    </div>
  )
}
