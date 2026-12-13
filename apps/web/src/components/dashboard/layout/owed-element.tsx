import { cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeftIcon, ArrowUpRightIcon } from 'lucide-react'
import type { DashboardWidgetDto, OwedContactRowDto } from '#/api/types.gen'
import { owedSummaryQuery } from '#/components/owed'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { ElementCard, ElementRow, Loading } from './element-card'

const OWED_TONE = {
  toMe: {
    tile: 'bg-chart-delta-good/10 text-chart-delta-good',
    badge: 'bg-chart-delta-good/15 text-chart-delta-good',
    text: 'text-chart-delta-good',
  },
  iOwe: {
    tile: 'bg-warning/15 text-warning-foreground dark:text-warning',
    badge: 'bg-warning/20 text-warning-foreground dark:text-warning',
    text: 'text-warning-foreground dark:text-warning',
  },
} as const

interface OwedPerson {
  contactId: string
  name: string
  toMe: number
  iOwe: number
}

/** People shown under the totals. */
const OWED_ROWS = 3

/**
 * « Argent dû » (#359): what I'm owed in green, what I owe in orange, then
 * the people with the most open. Never in the net worth.
 */
export function OwedElement({ widget }: { widget: DashboardWidgetDto }) {
  const { data } = useQuery(owedSummaryQuery)
  const side = widget.settings.owedSide ?? 'both'
  const showToMe = side !== 'i_owe'
  const showIOwe = side !== 'owed_to_me'
  const title =
    side === 'owed_to_me'
      ? 'On me doit'
      : side === 'i_owe'
        ? 'Je dois'
        : 'Argent dû'
  if (!data) {
    return (
      <ElementCard title={title} to={ROUTES.owed}>
        <Loading />
      </ElementCard>
    )
  }
  // One row per person, both sides on it when both are open (two
  // amounts, never offset here: « Compenser » does that, #484).
  const byContact = new Map<string, OwedPerson>()
  const add = (row: OwedContactRowDto, column: 'toMe' | 'iOwe') => {
    const person = byContact.get(row.contactId) ?? {
      contactId: row.contactId,
      name: row.name,
      toMe: 0,
      iOwe: 0,
    }
    person[column] = row.owedCents
    byContact.set(row.contactId, person)
  }
  if (showToMe) data.owedToMe.contacts.forEach((row) => add(row, 'toMe'))
  if (showIOwe) data.iOwe.contacts.forEach((row) => add(row, 'iOwe'))
  const people = [...byContact.values()]
    .sort((a, b) => Math.max(b.toMe, b.iOwe) - Math.max(a.toMe, a.iOwe))
    .slice(0, OWED_ROWS)
  const settled =
    (!showToMe || data.owedToMe.totalCents === 0) &&
    (!showIOwe || data.iOwe.totalCents === 0)
  // Nothing owed either way: no card at all, it comes back with the first
  // amount (the owner's « O3 · Carte cachée », 2026-12-11).
  if (settled) return null
  return (
    <ElementCard title={title} to={ROUTES.owed}>
      <div
        className={cn(
          'grid gap-2 px-2 pb-1',
          showToMe && showIOwe && 'grid-cols-2',
        )}
      >
        {showToMe && (
          <OwedTile toMe cents={data.owedToMe.totalCents} label="On me doit" />
        )}
        {showIOwe && (
          <OwedTile toMe={false} cents={data.iOwe.totalCents} label="Je dois" />
        )}
      </div>
      <ul>
        {people.map((person) => {
          const tone =
            person.toMe >= person.iOwe ? OWED_TONE.toMe : OWED_TONE.iOwe
          return (
            <ElementRow
              key={person.contactId}
              badge={
                <span
                  aria-hidden
                  className={cn(
                    'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold',
                    tone.badge,
                  )}
                >
                  {person.name.charAt(0).toUpperCase()}
                </span>
              }
              title={person.name}
              value={
                <span className="flex gap-2">
                  {person.toMe > 0 && (
                    <span className={OWED_TONE.toMe.text}>
                      +{formatWholeEuros(person.toMe)}
                    </span>
                  )}
                  {person.iOwe > 0 && (
                    <span className={OWED_TONE.iOwe.text}>
                      −{formatWholeEuros(person.iOwe)}
                    </span>
                  )}
                </span>
              }
              link={{
                to: ROUTES.owedContact,
                params: { contactId: person.contactId },
              }}
            />
          )
        })}
      </ul>
    </ElementCard>
  )
}

function OwedTile({
  toMe,
  cents,
  label,
}: {
  toMe: boolean
  cents: number
  label: string
}) {
  const Icon = toMe ? ArrowDownLeftIcon : ArrowUpRightIcon
  return (
    <div
      className={cn(
        'rounded-xl px-3 py-2',
        (toMe ? OWED_TONE.toMe : OWED_TONE.iOwe).tile,
      )}
    >
      <Icon aria-label={label} className="size-4" />
      <p className="text-lg font-semibold whitespace-nowrap tabular-nums">
        {formatWholeEuros(cents)}
      </p>
    </div>
  )
}

/* ---------------------------------------------------------------------------
 * Prochains prélèvements
 * ------------------------------------------------------------------------- */
