import { AnswerFigure, Button, EmptyState } from '@capi/ui'
import { Clock3Icon, HourglassIcon, PlusIcon } from 'lucide-react'
import type {
  SharedBudgetMonthDto,
  SharedLineDto,
  SharedMemberMonthDto,
} from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { OverPill, VividBlock } from '#/components/vivid-row'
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

/** Whole euros keep the row readable; under 1 € stays exact. */
const short = (cents: number) => formatWholeEuros(Math.abs(cents))

/**
 * A shared line as a block (the owner's « B · Rangées + qui a payé »,
 * 2026-12-15): the row fills with what is left, like an own budget, and
 * under it, in the same white block, the two-colour bar of who paid with
 * « Toi 60 € · Alex 29 € ». Over its target, the row stays white with an
 * amber « ↑ 3 € » pill.
 */
export function SharedLineRow({
  line,
  partnerName,
  onOpen,
}: {
  line: SharedLineDto
  partnerName: string
  onOpen: () => void
}) {
  const over = line.remainingCents < 0
  const share =
    over || line.targetCents <= 0 ? 0 : line.remainingCents / line.targetCents
  return (
    <VividBlock
      data-status={line.status}
      name={line.name}
      icon={line.icon}
      color={line.color}
      share={share}
      fill={line.status === 'warning' ? 'var(--chart-warning)' : undefined}
      openLabel={`${line.name} : ${formatWholeEuros(line.spentCents)} sur ${formatWholeEuros(line.targetCents)}`}
      meter={{
        label: `Reste sur ${line.name}`,
        now: Math.max(0, line.remainingCents),
        max: Math.max(0, line.targetCents),
        text: over
          ? `${short(line.remainingCents)} de trop`
          : `${short(line.remainingCents)} restants sur ${short(line.targetCents)}`,
      }}
      end={
        over ? (
          <OverPill amount={short(line.remainingCents)} />
        ) : (
          <>
            <b className="font-bold">{short(line.remainingCents)}</b>
            <span className="text-muted-foreground text-xs max-[360px]:sr-only">
              <span aria-hidden> / </span>
              {short(line.targetCents)}
            </span>
          </>
        )
      }
      onOpen={onOpen}
    >
      <DuoBar
        meCents={line.meCents}
        partnerCents={line.partnerCents}
        targetCents={Math.max(line.spentCents, 1)}
        className="h-1.5"
      />
      <p className="text-muted-foreground flex flex-wrap gap-x-3 text-xs tabular-nums">
        <span className="inline-flex items-center gap-1">
          <MemberDot member="me" />
          Toi {formatWholeEuros(line.meCents)}
        </span>
        <span className="inline-flex min-w-0 items-center gap-1">
          <MemberDot member="partner" />
          <span className="truncate">{partnerName}</span>{' '}
          {formatWholeEuros(line.partnerCents)}
        </span>
      </p>
    </VividBlock>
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
      <EmptyState
        title="Pas encore de ligne"
        actions={
          <Button size="lg" iconStart={<PlusIcon />} onClick={onAddLine}>
            Ajouter une ligne
          </Button>
        }
      />
    )
  }
  return (
    <div className="space-y-6">
      <AnswerFigure
        data-slot="shared-budget-answer"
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
              partnerName={partner.name}
              onOpen={() => onOpenLine(line)}
            />
          ))}
        </ul>
      </section>
    </div>
  )
}
