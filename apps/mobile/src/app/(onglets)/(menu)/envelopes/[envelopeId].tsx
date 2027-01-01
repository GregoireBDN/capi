import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Landmark, ListPlus, Mail, Pencil } from 'lucide-react-native'
import { View } from 'react-native'
import { dueText } from '@capi/shared/envelopes'
import { formatWholeEuros } from '@capi/shared/money'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { Estimate } from '#/envelopes/Estimate'
import { Hero } from '#/envelopes/Hero'
import { envelopeQuery } from '#/envelopes/queries'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Gated } from '#/nav/Gated'
import { PageEnd } from '#/nav/PageEnd'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { radii } from '#/lib/tokens'

const BACK = { label: 'Réserves', href: '/reserves' } as const

/**
 * An envelope's page (#428; #1095): what it holds over its target, what it
 * takes per month, « Ajouter » and « Retirer »; then « Où est l’argent »,
 * a card per account. « Modifier » is at the page's end.
 */
function Envelope() {
  const theme = useTheme()
  const { envelopeId } = useLocalSearchParams<{ envelopeId: string }>()
  const detail = useQuery(envelopeQuery(envelopeId))
  const envelope = detail.data
  if (detail.isError && !envelope)
    return (
      <LoadError
        error={detail.error}
        busy={detail.isFetching}
        onRetry={() => void detail.refetch()}
      />
    )
  if (!envelope)
    return (
      <Screen>
        <PageHeader title="Enveloppe" icon={Mail} back={BACK} />
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 260,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      </Screen>
    )
  const color = envelope.color ?? theme.primary
  const open = (
    pathname: '/de-cote' | '/enveloppe' | '/ligne-estimation',
    more: { mode?: string; index?: string } = {},
  ) => {
    haptic.open()
    router.push({ pathname, params: { id: envelope.id, ...more } })
  }
  const line = (index: number | null) =>
    open('/ligne-estimation', index === null ? {} : { index: String(index) })
  return (
    <Screen>
      <PageHeader
        title={envelope.name}
        subtitle={envelope.archived ? 'Archivée' : dueText(envelope.dueDate)}
        icon={categoryIcon(envelope.icon ?? 'piggy-bank')}
        color={color}
        back={BACK}
      />
      <Hero
        envelope={envelope}
        color={color}
        onMove={(mode) => open('/de-cote', { mode })}
      />
      {envelope.estimate && (
        <Estimate
          envelopeId={envelope.id}
          estimate={envelope.estimate}
          onLine={line}
        />
      )}
      <Where envelope={envelope} />
      <PageEnd>
        {/* A single target can be detailed line by line (#940). */}
        {envelope.estimate === null && !envelope.archived && (
          <Button
            kind="card"
            icon={ListPlus}
            label="Détailler le budget"
            onPress={() => line(null)}
          />
        )}
        <Button
          kind="card"
          icon={Pencil}
          label="Modifier"
          onPress={() => open('/enveloppe')}
        />
      </PageEnd>
    </Screen>
  )
}

/**
 * « Où est l’argent » (the owner's « A », #1095): a card per account
 * holding the envelope's money, its amount at the end.
 */
function Where({ envelope }: { envelope: EnvelopeDetailDto }) {
  const theme = useTheme()
  if (envelope.accounts.length === 0) return null
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Où est l’argent</SectionTitle>
      {envelope.accounts.map((account) => (
        <Row
          key={account.accountId}
          card
          leading={<Disc icon={Landmark} color={theme.muted} />}
          title={account.accountName}
          amount={formatWholeEuros(account.amountCents)}
        />
      ))}
    </View>
  )
}

export default function EnvelopeRoute() {
  return (
    <Gated path="/envelopes">
      <Envelope />
    </Gated>
  )
}
