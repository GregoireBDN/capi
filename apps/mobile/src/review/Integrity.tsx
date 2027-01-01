import { useQuery } from '@tanstack/react-query'
import {
  Coins,
  Handshake,
  Landmark,
  PencilLine,
  RotateCw,
  Scale,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { formatCents } from '@capi/shared/money'
import {
  findingSubject,
  findingText,
  INTEGRITY_WORDS,
  integrityHeading,
  uncheckedText,
} from '@capi/shared/month-review'
import type { IntegrityFindingDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { MergeDuo } from '#/merge/MergeDisc'
import { MergePair } from '#/merge/MergePair'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { Words } from './Lines'
import { openPage } from './open'
import { integrityQuery } from './queries'

/** A planned operation and the bank's rows it may be. */
export type ToMerge = NonNullable<IntegrityFindingDto['merge']>

/**
 * « À vérifier » (#427): what the stored data says against itself, one white
 * card per finding. An operation counted twice shows its two lines and
 * « Fusionner »; another finding opens the account it is fixed in. It never
 * blocks the close.
 */
export function Integrity({
  month,
  onMerge,
}: {
  month: string
  onMerge: (merge: ToMerge) => void
}) {
  const theme = useTheme()
  const integrity = useQuery(integrityQuery(month))
  if (integrity.isPending) return <Words>{INTEGRITY_WORDS.pending}</Words>
  if (!integrity.data)
    return (
      <>
        <Words>{INTEGRITY_WORDS.failed}</Words>
        <Button
          kind="quiet"
          icon={RotateCw}
          label="Réessayer"
          busy={integrity.isFetching}
          onPress={() => void integrity.refetch()}
        />
      </>
    )
  const { checks, findings } = integrity.data
  const unchecked = uncheckedText(checks)
  return (
    <>
      {findings.length === 0 ? (
        <Words>{INTEGRITY_WORDS.fine}</Words>
      ) : (
        <View style={{ gap: 11 }}>
          {findings.map((finding, index) => {
            const { merge } = finding
            return merge && merge.candidates.length > 0 ? (
              <MergePair
                key={index}
                expected={merge.expected}
                bank={merge.candidates[0]}
                onMerge={() => onMerge(merge)}
              />
            ) : (
              <Finding key={index} finding={finding} />
            )
          })}
        </View>
      )}
      {unchecked && <Words tone={theme.amber}>{unchecked}</Words>}
    </>
  )
}

/** « 3 points à vérifier ». */
export const useIntegrityHeading = (month: string) =>
  integrityHeading(useQuery(integrityQuery(month)).data?.findings.length ?? 0)

/**
 * Over that title (the owner's « Deux en une », 2027-01-01): the two lines
 * that count twice as two discs, else the first point's.
 */
export function IntegrityCrown({ month }: { month: string }) {
  const theme = useTheme()
  const findings = useQuery(integrityQuery(month)).data?.findings ?? []
  const merge = findings.find((f) => f.merge?.candidates.length)?.merge
  if (merge) return <MergeDuo expected={merge.expected} />
  const { icon, color } = CHECK_LOOKS[findings[0]?.check ?? 'totals']
  return (
    <Disc
      icon={icon}
      color={theme[color]}
      solid
      size={56}
      style={{ alignSelf: 'center' }}
    />
  )
}

const CHECK_LOOKS: Record<
  IntegrityFindingDto['check'],
  { icon: LucideIcon; color: keyof Theme & `chart${number}` }
> = {
  balances: { icon: Landmark, color: 'chart7' },
  crypto: { icon: Coins, color: 'chart2' },
  owed: { icon: Handshake, color: 'chart7' },
  totals: { icon: Scale, color: 'chart1' },
}

/** One finding: whose it is, what is wrong in a few words, the amount. */
function Finding({ finding }: { finding: IntegrityFindingDto }) {
  const theme = useTheme()
  const { icon, color } = CHECK_LOOKS[finding.check]
  const { accountId, amountCents } = finding
  return (
    <Row
      card
      leading={
        <Disc
          icon={finding.code === 'manual_not_reconciled' ? PencilLine : icon}
          color={theme[color]}
          solid
          size={44}
        />
      }
      title={findingSubject(finding)}
      subtitle={findingText(finding)}
      amount={amountCents === null ? undefined : formatCents(amountCents)}
      onPress={
        accountId === null
          ? undefined
          : () => openPage(`/accounts/${accountId}`, true)
      }
    />
  )
}
