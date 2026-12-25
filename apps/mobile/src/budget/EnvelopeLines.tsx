import { useQuery } from '@tanstack/react-query'
import { formatWholeEuros } from '@capi/shared/money'
import { openPage } from '#/home/open'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Block, LeftOf } from './Block'
import { envelopeMonthQuery } from './queries'

/**
 * The envelopes that paid this month (#428, « C. Une ligne Enveloppe »): a
 * line each among the budgets, « 715 € / 800 € » (paid / put aside) on a bar
 * in its colour. It leads to the envelope.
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
      end={
        <LeftOf
          left={formatWholeEuros(item.paidCents)}
          of={formatWholeEuros(item.putAsideCents)}
          wide
        />
      }
      bar={{
        value: item.paidCents,
        max: item.putAsideCents,
        color: item.color ?? theme.primary,
      }}
      onPress={() => openPage(`/envelopes/${item.envelopeId}`)}
    />
  ))
}
