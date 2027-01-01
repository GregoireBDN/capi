import {
  Button,
  CardRows,
  cn,
  IconDisc,
  ItemRow,
  PANEL_FIRST_ROW,
  PanelCorners,
  SheetHiddenBar,
} from '@capi/ui'
import { Link } from '@tanstack/react-router'
import {
  CoinsIcon,
  HandshakeIcon,
  LandmarkIcon,
  PencilLineIcon,
  ScaleIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { IntegrityDto, IntegrityFindingDto } from '#/api/types.gen'
import { accountLinkSearch } from '#/components/account-core'
import { MergeDuo, MergePair } from '#/components/operation-merge'
import { formatCents } from '@capi/shared/money'
import {
  findingSubject,
  findingText,
  INTEGRITY_WORDS,
  integrityHeading,
  uncheckedText,
} from '@capi/shared/month-review'
import { ROUTES } from '#/lib/routes'

/** The integrity query as the step needs it (#427). */
export interface IntegrityState {
  data: IntegrityDto | undefined
  isPending: boolean
  isError: boolean
  refetch: () => void
}

/** A planned operation and the bank's rows it may be. */
export type Merge = NonNullable<IntegrityFindingDto['merge']>

/**
 * « À vérifier » (#427): what the stored data says against itself, one white
 * card per finding. An operation counted twice shows its two lines and
 * « Fusionner »; another finding opens the account it is fixed in. It never
 * blocks the close.
 */
export function IntegrityStep({
  integrity,
  onMerge,
}: {
  integrity: IntegrityState
  onMerge: (merge: Merge) => void
}) {
  if (integrity.isPending) {
    return <p className="text-muted-foreground">{INTEGRITY_WORDS.pending}</p>
  }
  if (integrity.isError || !integrity.data) {
    return (
      <>
        <p className="text-muted-foreground">{INTEGRITY_WORDS.failed}</p>
        <Button size="sm" outline onClick={() => integrity.refetch()}>
          Réessayer
        </Button>
      </>
    )
  }
  const { checks, findings } = integrity.data
  const unchecked = uncheckedText(checks)
  return (
    <>
      {findings.length === 0 ? (
        <p className="text-muted-foreground">{INTEGRITY_WORDS.fine}</p>
      ) : (
        <CardRows aria-label="Points à vérifier">
          {findings.map((finding, index) => (
            <li key={index} data-code={finding.code}>
              {finding.merge && finding.merge.candidates.length > 0 ? (
                <MergePair
                  expected={finding.merge.expected}
                  bank={finding.merge.candidates[0]}
                  onMerge={() => onMerge(finding.merge!)}
                />
              ) : (
                <FindingRow finding={finding} />
              )}
            </li>
          ))}
        </CardRows>
      )}
      {unchecked && (
        <p className="text-warning-foreground dark:text-warning">{unchecked}</p>
      )}
    </>
  )
}

/**
 * The window's head (the owner's « Deux en une », 2027-01-01): the two lines
 * that count twice as two discs, else the first point's, over how many
 * points there are.
 */
export function IntegrityHead({
  integrity,
}: {
  integrity: IntegrityDto | undefined
}) {
  const findings = integrity?.findings ?? []
  const title = integrityHeading(findings.length)
  const merge = findings.find((f) => f.merge?.candidates.length)?.merge
  const look = CHECK_LOOKS[findings[0]?.check ?? 'totals']
  return (
    <>
      <SheetHiddenBar title={title} />
      <div className={cn(PANEL_FIRST_ROW, 'shrink-0 px-4 pb-2')}>
        <div className="relative text-center">
          <PanelCorners />
          {merge ? (
            <MergeDuo expected={merge.expected} />
          ) : (
            <IconDisc size="xl" color={look.color} className="mx-auto">
              <look.icon />
            </IconDisc>
          )}
          <p
            aria-hidden
            className="mt-2 text-[22px] leading-tight font-semibold"
          >
            {title}
          </p>
        </div>
      </div>
    </>
  )
}

const CHECK_LOOKS: Record<
  IntegrityFindingDto['check'],
  { icon: LucideIcon; color: string }
> = {
  balances: { icon: LandmarkIcon, color: 'var(--chart-7)' },
  crypto: { icon: CoinsIcon, color: 'var(--chart-2)' },
  owed: { icon: HandshakeIcon, color: 'var(--chart-7)' },
  totals: { icon: ScaleIcon, color: 'var(--chart-1)' },
}

/** One finding: whose it is, what is wrong in a few words, the amount. */
function FindingRow({ finding }: { finding: IntegrityFindingDto }) {
  const look = CHECK_LOOKS[finding.check]
  const Icon =
    finding.code === 'manual_not_reconciled' ? PencilLineIcon : look.icon
  const row = {
    variant: 'card' as const,
    leading: (
      <IconDisc color={look.color} size="lg">
        <Icon />
      </IconDisc>
    ),
    title: findingSubject(finding),
    wrapTitle: true,
    subtitle: findingText(finding),
    wrapSubtitle: true,
    amount:
      finding.amountCents === null
        ? undefined
        : formatCents(finding.amountCents),
  }
  if (finding.accountId === null) return <ItemRow {...row} />
  return (
    <ItemRow asChild {...row}>
      <Link
        to={ROUTES.account}
        params={{ accountId: finding.accountId }}
        search={accountLinkSearch('month-review')}
      />
    </ItemRow>
  )
}
