import {
  AnswerFigure,
  Button,
  CategoryIcon,
  cn,
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@capi/ui'
import { Clock3Icon, HourglassIcon, PlusIcon, UsersIcon } from 'lucide-react'
import type {
  SharedBudgetMonthDto,
  SharedLineDto,
  SharedMemberMonthDto,
} from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { DuoBar, MemberDot } from './DuoBar'

const dayOf = (date: string) => Number(date.slice(8, 10))

/** Why a member's figure is not the whole month: an icon, words for readers. */
function MemberState({ member }: { member: SharedMemberMonthDto }) {
  if (member.status === 'partial' && member.dataUntil) {
    const label = `connu jusqu’au ${dayOf(member.dataUntil)}`
    return (
      <span className="text-muted-foreground inline-flex items-center gap-0.5 text-xs">
        <Clock3Icon aria-hidden className="size-3.5" />
        <span>{dayOf(member.dataUntil)}</span>
        <span className="sr-only">{label}</span>
      </span>
    )
  }
  if (member.status === null || member.status === 'empty') {
    return (
      <HourglassIcon
        role="img"
        aria-label="rien encore ce mois"
        className="text-muted-foreground size-3.5"
      />
    )
  }
  return null
}

/** Each member's colour, name and total of the month. */
function Legend({ members }: { members: readonly SharedMemberMonthDto[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {members.map((member) => (
        <li key={member.member} className="inline-flex items-center gap-1.5">
          <MemberDot member={member.member} />
          <span className="truncate">{member.name}</span>
          <b className="tabular-nums">{formatWholeEuros(member.spentCents)}</b>
          <MemberState member={member} />
        </li>
      ))}
    </ul>
  )
}

/** A shared line's row: its name, total against target, the two-colour bar. */
export function SharedLineRow({
  line,
  onOpen,
}: {
  line: SharedLineDto
  onOpen: () => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        data-status={line.status}
        aria-label={`${line.name} : ${formatWholeEuros(line.spentCents)} sur ${formatWholeEuros(line.targetCents)}`}
        className={cn(
          'glass-card rounded-card hover:bg-muted/40 focus-visible:ring-ring/50 flex w-full items-center gap-2.5 p-3 text-left outline-none focus-visible:ring-[3px]',
          line.status === 'over' &&
            'bg-[color-mix(in_oklch,var(--chart-over)_6%,var(--card))]',
        )}
      >
        <CategoryIcon icon={line.icon} color={line.color} />
        <span className="min-w-0 flex-1 space-y-1.5">
          <span className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="truncate font-medium">{line.name}</span>
            <span className="ml-auto shrink-0 text-sm whitespace-nowrap tabular-nums">
              <b
                className={cn(
                  line.status === 'over' && 'text-chart-delta-bad',
                  line.status === 'warning' &&
                    'text-warning-foreground dark:text-warning',
                )}
              >
                {formatWholeEuros(line.spentCents)}
              </b>
              <span className="text-muted-foreground">
                {' '}
                / {formatWholeEuros(line.targetCents)}
              </span>
            </span>
          </span>
          <DuoBar
            meCents={line.meCents}
            partnerCents={line.partnerCents}
            targetCents={line.targetCents}
            paceCents={line.paceCents}
          />
        </span>
      </button>
    </li>
  )
}

/**
 * A shared budget as a whole (#562), in its sheet: what is left for both as
 * the big figure with a two-colour bar (the user blue, the other violet) and
 * each one's total, then one row per line. A row opens its sheet.
 */
export function SharedBudgetView({
  data,
  onOpenLine,
  onAddLine,
}: {
  data: SharedBudgetMonthDto
  onOpenLine: (line: SharedLineDto) => void
  onAddLine: () => void
}) {
  const { totals } = data
  const over = totals.remainingCents < 0
  const me = data.members.find((m) => m.member === 'me')!
  const partner = data.members.find((m) => m.member === 'partner')!
  if (data.lines.length === 0) {
    return (
      <Empty className="glass-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UsersIcon />
          </EmptyMedia>
          <EmptyTitle>Aucune ligne</EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <Button iconStart={<PlusIcon />} onClick={onAddLine}>
            Ajouter une ligne
          </Button>
        </EmptyContent>
      </Empty>
    )
  }
  return (
    <div className="space-y-6">
      <AnswerFigure
        data-slot="shared-budget-answer"
        icon={<UsersIcon />}
        label={over ? 'Dépassement à deux' : 'Reste à deux'}
        value={formatWholeEuros(Math.abs(totals.remainingCents))}
        tone={
          over
            ? 'bad'
            : totals.overCount + totals.warningCount > 0
              ? 'warning'
              : 'good'
        }
      >
        <DuoBar
          meCents={me.spentCents}
          partnerCents={partner.spentCents}
          targetCents={totals.targetCents}
        />
        <Legend members={data.members} />
      </AnswerFigure>
      <section aria-label="Lignes du budget commun" className="space-y-3">
        <ul className="space-y-2">
          {data.lines.map((line) => (
            <SharedLineRow
              key={line.id}
              line={line}
              onOpen={() => onOpenLine(line)}
            />
          ))}
        </ul>
      </section>
    </div>
  )
}
