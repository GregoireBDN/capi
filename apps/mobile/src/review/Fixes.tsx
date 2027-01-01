import { Check } from 'lucide-react-native'
import { fixesText } from '@capi/shared/month-review'
import type { Fix, FixKey } from '@capi/shared/month-review'
import { Card } from '#/ui/Card'
import { CountBadge } from '#/ui/CountBadge'
import { PalePill } from '#/ui/PalePill'
import { Row } from '#/ui/Row'
import { StatePill } from './MonthTop'
import { openFixes, openPage, openReviewQueue } from './open'

/**
 * « 15 à régler › » (#1900): the steps left before the close as one small
 * blue pill level with the month's answer, no longer a card each. It opens
 * their list in a half panel; a single step opens at once. « Tout est en
 * ordre » once none is left.
 */
export function FixesPill({
  month,
  fixes,
}: {
  month: string
  fixes: readonly Fix[]
}) {
  const text = fixesText(fixes)
  if (text === null)
    return <StatePill icon={Check}>Tout est en ordre</StatePill>
  const [first, ...others] = fixes
  const only = others.length === 0 && !first.link ? first.key : undefined
  return (
    <PalePill
      more
      word={text}
      label={text}
      onPress={() => openFixes(month, only)}
    />
  )
}

/**
 * The steps left, a line each with its count. A step with nothing to read
 * first goes straight to where it is fixed, the others turn the page.
 */
export function FixList({
  month,
  fixes,
  onStep,
}: {
  month: string
  fixes: readonly Fix[]
  onStep: (fix: FixKey) => void
}) {
  const open = (fix: Fix) => {
    if (fix.link === 'review') openReviewQueue(month, true)
    else if (fix.link === 'subscriptions') openPage('/subscriptions', true)
    else onStep(fix.key)
  }
  return (
    <Card style={{ paddingVertical: 6 }}>
      {fixes.map((fix) => (
        <Row
          key={fix.key}
          title={fix.title}
          trailing={<CountBadge value={fix.count ?? 0} />}
          onPress={() => open(fix)}
        />
      ))}
    </Card>
  )
}
