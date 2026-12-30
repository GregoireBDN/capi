import { useQuery } from '@tanstack/react-query'
import { rowBar } from '@capi/shared/figure-bar'
import { formatWholeEuros } from '@capi/shared/money'
import { openPage } from '#/home/open'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Block, Target } from './Block'
import { envelopeMonthQuery } from './queries'

/**
 * The envelopes that paid this month (#428, « C. Une ligne Enveloppe »): a
 * line each among the budgets, what was put aside beside its name, what it
 * paid in its bar and what is left at its end. It leads to the envelope.
 */
export function EnvelopeLines({ month }: { month: string }) {
  const theme = useTheme()
  const { data } = useQuery(envelopeMonthQuery(month))
  return (data?.envelopes ?? []).map((item) => (
    <Block
      key={item.envelopeId}
      icon={categoryIcon(item.icon)}
      color={item.color}
      name={item.name}
      label={`Enveloppe ${item.name}, ${formatWholeEuros(item.paidCents)} payés sur ${formatWholeEuros(item.putAsideCents)} mis de côté`}
      end={<Target amount={formatWholeEuros(item.putAsideCents)} />}
      bar={{
        bar: rowBar({
          doneCents: item.paidCents,
          targetCents: item.putAsideCents,
        }),
        color: item.color ?? theme.primary,
      }}
      onPress={() => openPage(`/envelopes/${item.envelopeId}`)}
    />
  ))
}
