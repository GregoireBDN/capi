import { formatWholeEuros } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react-native'
import { View } from 'react-native'
import { categoryIcon } from '#/lib/icons'
import { envelopesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardWidgetDto } from '#/api/types.gen'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { FilledRow } from './FilledRow'
import { openPage } from './open'
import { Loading, Quiet } from './Quiet'

const MOST = 6

/**
 * « Enveloppes » (#429): a row each, filled as far as its share of its
 * target (no fill without one), what it holds at the end; the row opens the
 * envelope. Money set aside, never a balance.
 */
export function EnvelopesSection({ widget }: { widget: DashboardWidgetDto }) {
  const theme = useTheme()
  const { data } = useQuery(envelopesQuery)
  const chosen = widget.envelopeIds
  const envelopes = (data ?? []).filter(
    ({ id, archived }) => !archived && (chosen === null || chosen.includes(id)),
  )
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle onOpen={() => openPage('/reserves')}>
        Enveloppes
      </SectionTitle>
      {!data && <Loading />}
      {data && envelopes.length === 0 && <Quiet>Aucune enveloppe</Quiet>}
      {envelopes.slice(0, MOST).map((envelope) => {
        const ratio = envelope.plan.progressRatio
        const share =
          ratio === null ? null : Math.round(Math.min(ratio, 1) * 100)
        const held = formatWholeEuros(envelope.totalCents)
        return (
          <FilledRow
            key={envelope.id}
            icon={categoryIcon(envelope.icon ?? 'piggy-bank')}
            color={envelope.color ?? theme.primary}
            name={envelope.name}
            label={`${envelope.name}, ${held}${share === null ? '' : `, ${share} %`}${envelope.plan.reached ? ', objectif atteint' : ''}`}
            fill={share === null ? undefined : { value: share, max: 100 }}
            onPress={() => openPage(`/envelopes/${envelope.id}`)}
          >
            {envelope.plan.reached && (
              <Check size={18} color={theme.foreground} strokeWidth={2.6} />
            )}
            <T weight={700} tabular>
              {held}
            </T>
          </FilledRow>
        )
      })}
    </View>
  )
}
