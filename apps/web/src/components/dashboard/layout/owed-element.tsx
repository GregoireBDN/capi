import { AnswerFigure, Card, cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowDownLeftIcon, ArrowUpRightIcon } from 'lucide-react'
import type { DashboardWidgetDto, OwedContactRowDto } from '#/api/types.gen'
import { owedSummaryQuery, useContactPhoto } from '#/components/owed'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { ElementCard, ElementTitle, Loading } from './element-card'
import { FlowBar } from '#/components/shared'

const OWED_TONE = {
  toMe: {
    badge: 'bg-chart-delta-good/15 text-chart-delta-good',
    text: 'text-chart-delta-good',
  },
  iOwe: {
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

const OWED_TITLE = {
  both: 'Argent dû',
  owed_to_me: 'On me doit',
  i_owe: 'Je dois',
} as const

/** People shown under the totals. */
const OWED_ROWS = 3

/**
 * « Argent dû » (#359), drawn like « Le mois » (owner, 2026-12-17, #1177
 * « A · Chiffre + barre + personnes »): on the page under its title, what
 * comes back once both sides are counted as the big figure (green when I'm
 * owed more, ink otherwise, never orange: #959), the tug bar of what I'm
 * owed (green, left) against what I owe (orange, right), then a card for
 * each of the people with the most open. Never in the net worth.
 */
export function OwedElement({ widget }: { widget: DashboardWidgetDto }) {
  const { data } = useQuery(owedSummaryQuery)
  const side = widget.settings.owedSide ?? 'both'
  const showToMe = side !== 'i_owe'
  const showIOwe = side !== 'owed_to_me'
  const title = OWED_TITLE[side]
  if (!data) {
    return (
      <ElementCard title={title} to={ROUTES.owed}>
        <Loading />
      </ElementCard>
    )
  }
  const toMe = showToMe ? data.owedToMe.totalCents : 0
  const iOwe = showIOwe ? data.iOwe.totalCents : 0
  // Nothing owed either way: no element at all, it comes back with the
  // first amount (the owner's « O3 · Carte cachée », 2026-12-11).
  if (toMe === 0 && iOwe === 0) return null
  const people = topPeople(
    showToMe ? data.owedToMe.contacts : [],
    showIOwe ? data.iOwe.contacts : [],
  )
  return (
    <section className="min-w-0 space-y-1.5">
      <ElementTitle title={title} to={ROUTES.owed} />
      <dl className="px-1">
        <OwedFigure
          label={side === 'both' ? 'Solde' : title}
          toMe={toMe}
          iOwe={iOwe}
          signed={side === 'both'}
        />
        <FlowBar
          testId="owed-bar"
          inCents={toMe}
          outCents={iOwe}
          inLabel="On me doit"
          outLabel="Je dois"
        />
      </dl>
      {people.length > 0 && (
        <ul className="mt-3 space-y-2">
          {people.map((person) => (
            <PersonCard key={person.contactId} person={person} />
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * The big figure: what comes back once both sides are counted, signed; one
 * side only, that side's total as it reads. Green when I'm owed, else ink.
 */
function OwedFigure({
  label,
  toMe,
  iOwe,
  signed,
}: {
  label: string
  toMe: number
  iOwe: number
  signed: boolean
}) {
  const balance = toMe - iOwe
  return (
    <>
      <dt className="sr-only">{label}</dt>
      <dd data-testid="owed-figure">
        <AnswerFigure
          size="card"
          tone={balance > 0 ? 'good' : 'neutral'}
          value={
            signed
              ? formatSignedWholeEuros(balance)
              : formatWholeEuros(toMe + iOwe)
          }
        />
      </dd>
    </>
  )
}

/**
 * One row per person, both sides on it when both are open (two amounts,
 * netted in the refund, #1230), the most open first.
 */
function topPeople(
  toMe: OwedContactRowDto[],
  iOwe: OwedContactRowDto[],
): OwedPerson[] {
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
  toMe.forEach((row) => add(row, 'toMe'))
  iOwe.forEach((row) => add(row, 'iOwe'))
  return [...byContact.values()]
    .sort((a, b) => Math.max(b.toMe, b.iOwe) - Math.max(a.toMe, a.iOwe))
    .slice(0, OWED_ROWS)
}

/**
 * One card per person (owner, 2026-12-17): what is left between us once
 * both sides are counted, signed, green when they owe me, orange when I owe
 * them; both sides under the name when both are open, in grey with coloured
 * arrows. Only shown here: the
 * receivables stay open until repaid; the refund nets both (#1230).
 */
function PersonCard({ person }: { person: OwedPerson }) {
  const balance = person.toMe - person.iOwe
  const tone = balance >= 0 ? OWED_TONE.toMe : OWED_TONE.iOwe
  // Their photo when they have one (#1227), else the initial in the tone.
  const photo = useContactPhoto(person.name)
  return (
    <li>
      <Card className="min-w-0 gap-0 p-0">
        <Link
          to={ROUTES.owedContact}
          params={{ contactId: person.contactId }}
          className="hover:bg-muted/60 focus-visible:ring-ring flex min-h-14 items-center gap-3 rounded-[inherit] px-3 py-2 text-sm outline-none focus-visible:ring-2"
        >
          <span
            aria-hidden
            className={cn(
              'grid size-8 shrink-0 place-items-center overflow-hidden rounded-full text-xs font-semibold',
              !photo && tone.badge,
            )}
          >
            {photo ? (
              <img src={photo} alt="" className="size-full object-cover" />
            ) : (
              person.name.charAt(0).toUpperCase()
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{person.name}</span>
            {person.toMe > 0 && person.iOwe > 0 && (
              // Both sides in grey, only their arrows in colour (owner,
              // 2026-12-17, « C · Flèches en texte »).
              <span
                data-testid="owed-person-sides"
                className="text-muted-foreground flex flex-wrap gap-x-2 text-xs tabular-nums [&_svg]:size-3 [&_svg]:shrink-0 [&_svg]:stroke-[2.5]"
              >
                <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
                  <ArrowDownLeftIcon
                    aria-label="On me doit"
                    className={OWED_TONE.toMe.text}
                  />
                  {formatWholeEuros(person.toMe)}
                </span>
                <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
                  <ArrowUpRightIcon
                    aria-label="Je dois"
                    className={OWED_TONE.iOwe.text}
                  />
                  {formatWholeEuros(person.iOwe)}
                </span>
              </span>
            )}
          </span>
          <span
            data-testid="owed-person-balance"
            className={cn(
              'shrink-0 font-bold whitespace-nowrap tabular-nums',
              balance === 0 ? 'text-muted-foreground' : tone.text,
            )}
          >
            {balance === 0
              ? formatWholeEuros(0)
              : formatSignedWholeEuros(balance)}
          </span>
        </Link>
      </Card>
    </li>
  )
}

/* ---------------------------------------------------------------------------
 * Prochains prélèvements
 * ------------------------------------------------------------------------- */
