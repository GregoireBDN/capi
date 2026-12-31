import { ConfirmDialog, cn, IconDisc } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CalendarClockIcon,
  CalendarIcon,
  CheckIcon,
  HourglassIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import type {
  ContactSharedItemDto,
  ExpectedRepaymentDto,
} from '#/api/types.gen'
import { NO_CATEGORY } from '#/components/categories'
import { ROUTES } from '#/lib/routes'
import { monthDayLabel } from '@capi/shared/monthly-charges'
import { stopContactCharge } from './contact-charges'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'
import { shortDay } from './format'
import { SectionTitle } from '#/components/shared'
import { afterOwedChanged, owedErrorMessage } from './queries'

/**
 * The recurring charges shared with someone, on their page (the owner's mix
 * of « A · Lignes » and « B · Pastilles », 2026-12-11): one full-width pill
 * per charge with its monogram, its name and their part per month, green
 * when they pay it back, orange when the owner passes it on (a shared
 * income, #950) or owes his part of a charge they pay every month (#1027,
 * its day beside it). The net per month in the title; when it goes both
 * ways, the two sides apart under it, each with its own sum (the owner's
 * ask, 2026-12-11). A tap opens Abonnements, where the share is changed;
 * on a charge they pay, it offers to stop it. This month's charge not
 * booked yet shows its day (« 📅 31 déc. », muted: nothing owed yet) or
 * « ✓ » once paid ahead (the owner's « C · Hors des comptes », 2026-12-12:
 * « Les comptes » keeps only what happened). On the page in E (#1179):
 * the title and the net on the page, each charge a white pill.
 */
export function SharedMonthlyCard({
  name,
  items,
  expected = [],
}: {
  name: string
  items: ContactSharedItemDto[]
  expected?: readonly ExpectedRepaymentDto[]
}) {
  const due = dueByItem(expected)
  const owed = items.filter((item) => item.direction === 'debit')
  const owe = items.filter((item) => item.direction === 'credit')
  const total = (list: ContactSharedItemDto[]) =>
    list.reduce((sum, item) => sum + item.monthlyCents, 0)
  const net = total(owed) - total(owe)
  const both = owed.length > 0 && owe.length > 0
  return (
    <section
      data-slot="shared-monthly"
      aria-labelledby="shared-monthly-title"
      className="space-y-[12px]"
    >
      <SectionTitle
        id="shared-monthly-title"
        title="Chaque mois"
        tight
        end={
          <span
            className={cn(
              'font-bold whitespace-nowrap tabular-nums',
              net > 0
                ? OWED_TONE
                : net < 0
                  ? OWE_TONE
                  : 'text-muted-foreground',
            )}
          >
            {net < 0 ? '−' : '+'}
            {shortCents(Math.abs(net))}
          </span>
        }
      />
      <div className="space-y-[12px]">
        {both ? (
          <>
            <Side
              title={`${name} vous doit`}
              items={owed}
              cents={total(owed)}
              due={due}
            />
            <Side
              title="Vous lui devez"
              items={owe}
              cents={-total(owe)}
              due={due}
            />
          </>
        ) : (
          <Pills items={items} due={due} />
        )}
      </div>
    </section>
  )
}

/** This month's charge of each recurring item, not booked yet. */
type Due = Map<string, ExpectedRepaymentDto>

function dueByItem(expected: readonly ExpectedRepaymentDto[]): Due {
  return new Map(
    expected
      .filter((item) => item.receivableId === null)
      .map((item) => [item.recurringItemId, item]),
  )
}

/** « 📅 31 déc. » until it is paid, « ✓ » once paid ahead. */
function DueBadge({ item }: { item: ExpectedRepaymentDto }) {
  if (item.receivedCents >= item.expectedCents) {
    return (
      <span className={cn('flex shrink-0 items-center text-xs', OWED_TONE)}>
        <CheckIcon role="img" aria-label="Réglé d’avance" className="size-4" />
      </span>
    )
  }
  return (
    <span className="text-muted-foreground flex shrink-0 items-center gap-1 text-xs whitespace-nowrap tabular-nums">
      <CalendarClockIcon aria-hidden className="size-3.5" />
      <span className="sr-only">Prévu le </span>
      {/* Only the icon where the name would be cut (a 320px phone). */}
      <span className="sr-only @min-[14rem]:not-sr-only">
        {shortDay(item.date)}
      </span>
    </span>
  )
}

/** One side of the month, its sum on the right of its title. */
function Side({
  title,
  items,
  cents,
  due,
}: {
  title: string
  items: ContactSharedItemDto[]
  cents: number
  due: Due
}) {
  return (
    <section className="space-y-[8px]">
      <h3 className="text-muted-foreground flex gap-3 px-2 text-xs font-semibold">
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <span
          className={cn(
            'font-semibold whitespace-nowrap tabular-nums',
            cents < 0 ? OWE_TONE : OWED_TONE,
          )}
        >
          {cents < 0 ? '−' : '+'}
          {shortCents(Math.abs(cents))}
        </span>
      </h3>
      <Pills items={items} due={due} />
    </section>
  )
}

function Pills({ items, due }: { items: ContactSharedItemDto[]; due: Due }) {
  return (
    <ul className="@container space-y-[10px]">
      {items.map((item) => (
        <li key={item.recurringItemId ?? item.contactChargeId}>
          {item.contactChargeId ? (
            <ChargePill item={item} chargeId={item.contactChargeId} />
          ) : (
            <Link to={ROUTES.subscriptions} className={PILL}>
              <PillContent
                item={item}
                badge={(() => {
                  const charge = item.recurringItemId
                    ? due.get(item.recurringItemId)
                    : undefined
                  return charge && <DueBadge item={charge} />
                })()}
              />
            </Link>
          )}
        </li>
      ))}
    </ul>
  )
}

// White and raised: on the page (E, #1179) only what opens is a card.
const PILL =
  'card-surface flex min-h-[56px] w-full items-center gap-3 rounded-full py-[8px] pr-4 pl-2 text-left'

function PillContent({
  item,
  badge,
}: {
  item: ContactSharedItemDto
  badge?: React.ReactNode
}) {
  const inbound = item.direction === 'debit'
  return (
    <>
      <IconDisc
        color={item.categoryColor ?? NO_CATEGORY}
        monogram={item.name}
        size="lg"
      />
      <span className="min-w-0 flex-1 truncate">{item.name}</span>
      {badge}
      <span
        className={cn(
          'shrink-0 font-semibold whitespace-nowrap tabular-nums',
          inbound ? OWED_TONE : OWE_TONE,
        )}
      >
        <span className="sr-only">
          {inbound ? 'Vous doit ' : 'Vous lui devez '}
        </span>
        {shortCents(item.monthlyCents)}
      </span>
    </>
  )
}

/**
 * A charge she pays every month (#1027): its day beside the amount, a tap
 * offers to stop it (the debts already noted stay).
 */
function ChargePill({
  item,
  chargeId,
}: {
  item: ContactSharedItemDto
  chargeId: string
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const day = item.dayOfMonth ?? 31
  const stop = useMutation({
    mutationFn: () => stopContactCharge(chargeId),
    onSuccess: async () => {
      setOpen(false)
      await afterOwedChanged(queryClient)
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button type="button" className={PILL}>
          <PillContent
            item={item}
            badge={
              item.startsOn ? (
                // Not started yet (#1036): an hourglass and its first day,
                // the icon alone where the name would be cut.
                <span className="text-muted-foreground flex shrink-0 items-center gap-1 text-xs whitespace-nowrap tabular-nums">
                  <HourglassIcon aria-hidden className="size-3.5" />
                  <span className="sr-only">À partir du </span>
                  <span className="sr-only @min-[14rem]:not-sr-only">
                    {shortDay(item.startsOn)}
                  </span>
                </span>
              ) : (
                <span className="text-muted-foreground flex shrink-0 items-center gap-1 text-xs tabular-nums">
                  <CalendarIcon aria-hidden className="size-3.5" />
                  <span className="sr-only">Chaque mois </span>
                  {day >= 31 ? 'fin' : day}
                </span>
              )
            }
          />
        </button>
      }
      title={`Arrêter ${item.name} ?`}
      description={
        item.startsOn
          ? `Rien n’est encore noté : ${item.name} ne commencera pas.`
          : `Plus de ${shortCents(item.monthlyCents)} noté ${monthDayLabel(day)} du mois. Ce qui est déjà noté reste.`
      }
      confirmLabel="Arrêter"
      variant="danger"
      loading={stop.isPending}
      onConfirm={() => stop.mutate()}
    />
  )
}
