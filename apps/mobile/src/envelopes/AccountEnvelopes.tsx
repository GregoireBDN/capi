import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  ArrowLeftRight,
  Pencil,
  Plus,
  TriangleAlert,
} from 'lucide-react-native'
import { View } from 'react-native'
import { freeShare, FULL_BP } from '@capi/shared/account-envelopes'
import { formatBasisPoints } from '@capi/shared/envelopes'
import { formatCents } from '@capi/shared/money'
import type { AccountEnvelopesDto, EnvelopeSummaryDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { envelopesQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Hatch } from '#/ui/Hatch'
import { Meter } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { accountEnvelopesQuery } from './queries'
import { StepRow } from './StepRow'

const DISC = 36

/** « Libre »: hatched, muted. */
export function FreeDisc() {
  const theme = useTheme()
  return (
    <View
      style={{
        width: DISC,
        height: DISC,
        borderRadius: DISC / 2,
        overflow: 'hidden',
        backgroundColor: theme.control,
      }}
    >
      <Hatch color={theme.muted} height={DISC} />
    </View>
  )
}

export function EnvelopeDisc({
  envelope,
}: {
  envelope: { icon: string | null; color: string | null }
}) {
  const theme = useTheme()
  return (
    <Disc
      icon={categoryIcon(envelope.icon ?? 'piggy-bank')}
      color={envelope.color ?? theme.primary}
    />
  )
}

type Panel = '/deplacer' | '/cle' | '/reduire' | '/nouvelle-enveloppe'

/**
 * An account's envelopes (#428; « E », the owner 2026-12-18), on its page:
 * the warning when the balance is under its envelopes, a card per envelope
 * with its share of the balance, « Libre » last, « Déplacer » and
 * « Nouvelle enveloppe », then the split key. Nothing while the module is
 * off; an archived account only shows.
 */
export function AccountEnvelopes({
  accountId,
  writable,
}: {
  accountId: string
  writable: boolean
}) {
  const on = useModules()('envelopes')
  const split = useQuery({ ...accountEnvelopesQuery(accountId), enabled: on })
  const all = useQuery({ ...envelopesQuery, enabled: on })
  if (!on || !split.data) return null
  const data = split.data
  const open = (pathname: Panel) => {
    haptic.open()
    router.push({ pathname, params: { account: accountId } })
  }
  return (
    <>
      {data.shortfallCents > 0 && (
        <Shortfall
          cents={data.shortfallCents}
          onReduce={writable ? () => open('/reduire') : undefined}
        />
      )}
      <View style={{ gap: 11 }}>
        <SectionTitle>Enveloppes</SectionTitle>
        <Shares data={data} />
        {writable && (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {data.envelopes.length > 0 && (
              <View style={{ flex: 1 }}>
                <Button
                  kind="quiet"
                  icon={ArrowLeftRight}
                  label="Déplacer"
                  onPress={() => open('/deplacer')}
                />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Button
                kind="quiet"
                icon={Plus}
                label="Nouvelle"
                onPress={() => open('/nouvelle-enveloppe')}
              />
            </View>
          </View>
        )}
      </View>
      {(all.data ?? []).length > 0 && (
        <SplitKey
          data={data}
          envelopes={all.data ?? []}
          onEdit={writable ? () => open('/cle') : undefined}
        />
      )}
    </>
  )
}

/**
 * The balance is under its envelopes (#1531, the owner's « A · Une ligne »,
 * 2026-12-27, the sentences gone): a triangle, what is missing as the
 * figure, « Réduire ». Said, never fixed by itself.
 */
function Shortfall({
  cents,
  onReduce,
}: {
  cents: number
  onReduce?: () => void
}) {
  const theme = useTheme()
  return (
    <Card
      style={{
        padding: 12,
        paddingLeft: 14,
        gap: 12,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Disc icon={TriangleAlert} color={theme.amber} size={42} />
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLabel={`Il manque ${formatCents(cents)} pour couvrir les enveloppes`}
        style={{ flex: 1 }}
      >
        <T size={14.5} color={theme.muted} numberOfLines={1}>
          Il manque
        </T>
        <T
          size={21}
          weight={700}
          tabular
          color={theme.amber}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {formatCents(cents)}
        </T>
      </View>
      {onReduce && (
        <Press
          accessibilityLabel="Réduire les enveloppes"
          onPress={onReduce}
          style={{
            minHeight: 44,
            borderRadius: 22,
            paddingHorizontal: 18,
            justifyContent: 'center',
            backgroundColor: theme.primary,
          }}
        >
          <T size={17} weight={600} color={theme.onPrimary} numberOfLines={1}>
            Réduire
          </T>
        </Press>
      )}
    </Card>
  )
}

/** A card per envelope with its share of the balance as a bar, « Libre » last. */
function Shares({ data }: { data: AccountEnvelopesDto }) {
  const theme = useTheme()
  const free = data.envelopes.length > 0 ? freeShare(data) : null
  return (
    <>
      {data.envelopes.map((envelope) => (
        <Row
          key={envelope.envelopeId}
          card
          leading={<EnvelopeDisc envelope={envelope} />}
          title={envelope.name}
          amount={formatCents(envelope.amountCents)}
          meter={
            envelope.shareOfBalance !== null && (
              <Meter
                label={`${envelope.name} : part du solde`}
                valueText={formatBasisPoints(envelope.shareOfBalance)}
                value={envelope.shareOfBalance}
                max={FULL_BP}
                color={envelope.color ?? theme.primary}
              />
            )
          }
          onPress={() => {
            haptic.open()
            router.push(`/envelopes/${envelope.envelopeId}`)
          }}
        />
      ))}
      <Row
        card
        leading={<FreeDisc />}
        title="Libre"
        amount={data.freeCents === null ? '—' : formatCents(data.freeCents)}
        meter={
          free !== null && (
            <Meter
              label="Libre : part du solde"
              valueText={formatBasisPoints(free)}
              value={free}
              max={FULL_BP}
              color={theme.muted}
            />
          )
        }
      />
    </>
  )
}

/** « Clé de répartition »: each envelope's share of a saving, « Libre » the rest. */
function SplitKey({
  data,
  envelopes,
  onEdit,
}: {
  data: AccountEnvelopesDto
  envelopes: readonly EnvelopeSummaryDto[]
  onEdit?: () => void
}) {
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Clé de répartition</SectionTitle>
      <Card style={{ padding: 6 }}>
        {data.splitKey.map((share) => {
          const envelope = envelopes.find(({ id }) => id === share.envelopeId)
          if (!envelope) return null
          return (
            <StepRow
              key={share.envelopeId}
              disc={<EnvelopeDisc envelope={envelope} />}
              name={envelope.name}
              value={formatBasisPoints(share.basisPoints)}
            />
          )
        })}
        <StepRow
          disc={<FreeDisc />}
          name="Libre"
          value={formatBasisPoints(data.freeBasisPoints)}
        />
      </Card>
      {onEdit && (
        <Button
          kind="quiet"
          icon={Pencil}
          label="Modifier la clé"
          onPress={onEdit}
        />
      )}
    </View>
  )
}
