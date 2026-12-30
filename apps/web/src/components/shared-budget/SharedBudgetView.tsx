import { AnswerFigure, Button, EmptyState, Legend } from '@capi/ui'
import { Clock3Icon, HourglassIcon, PlusIcon } from 'lucide-react'
import type {
  SharedBudgetMonthDto,
  SharedLineDto,
  SharedMemberMonthDto,
} from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'
import { LeftAmount, OverPill, VividBlock } from '#/components/vivid-row'
import { AddPill, SectionTitle } from '#/components/shared'
import { DuoBar, MEMBER_COLOR } from './DuoBar'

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
function MembersLegend({
  members,
}: {
  members: readonly SharedMemberMonthDto[]
}) {
  return (
    <Legend
      className="gap-x-4 text-sm"
      items={members.map((member) => ({
        key: member.member,
        label: member.name,
        color: MEMBER_COLOR[member.member],
        amount: (
          <span className="inline-flex items-center gap-1.5">
            {formatWholeEuros(member.spentCents)}
            <MemberState member={member} />
          </span>
        ),
      }))}
    />
  )
}

/** Whole euros keep the row readable; under 1 € stays exact. */
const short = (cents: number) => formatWholeEuros(Math.abs(cents))

/**
 * A shared line as a block (the owner's « B · Rangées + qui a payé »,
 * 2026-12-15): like an own budget, its bar under the name in two colours,
 * who paid what against the target, and « Toi 60 € · Alex 29 € » under
 * it. Over its target, an amber « ↑ 3 € » pill.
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
  return (
    <VividBlock
      data-status={line.status}
      name={line.name}
      icon={line.icon}
      color={line.color}
      share={0}
      bar={
        <DuoBar
          meCents={line.meCents}
          partnerCents={line.partnerCents}
          targetCents={line.targetCents}
          className="h-1.5"
        />
      }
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
            <LeftAmount>
              <b className="font-bold">{short(line.remainingCents)}</b>
            </LeftAmount>
            <span className="text-muted-foreground text-xs max-[360px]:sr-only">
              <span aria-hidden> / </span>
              {short(line.targetCents)}
            </span>
          </>
        )
      }
      onOpen={onOpen}
    >
      <Legend
        items={[
          {
            key: 'me',
            label: 'Toi',
            color: MEMBER_COLOR.me,
            amount: formatWholeEuros(line.meCents),
          },
          {
            key: 'partner',
            label: partnerName,
            color: MEMBER_COLOR.partner,
            amount: formatWholeEuros(line.partnerCents),
          },
        ]}
      />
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
        <MembersLegend members={data.members} />
      </AnswerFigure>
      <section aria-label="Lignes du budget commun" className="space-y-3">
        <SectionTitle
          title="Lignes"
          end={<AddPill label="Ajouter une ligne" onClick={onAddLine} />}
        />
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
