import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { ArrowLeftRight, TriangleAlert, Wallet } from 'lucide-react-native'
import { View } from 'react-native'
import { freeShare, FULL_BP } from '@capi/shared/account-envelopes'
import { formatBasisPoints } from '@capi/shared/envelopes'
import { formatCents } from '@capi/shared/money'
import type { AccountEnvelopesDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { AddPill } from '#/ui/AddPill'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Meter } from '#/ui/Meter'
import { PalePill } from '#/ui/PalePill'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { accountEnvelopesQuery } from './queries'

/** « Libre »: a wallet, muted. */
export function FreeDisc() {
  const theme = useTheme()
  return <Disc icon={Wallet} color={theme.muted} />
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

type Panel = '/deplacer' | '/reduire' | '/nouvelle-enveloppe'

/**
 * An account's envelopes (#428; « E », the owner 2026-12-18), on its page:
 * the warning when the balance is under its envelopes, a card per envelope
 * with its share of the balance, « Libre » last, « Déplacer » and
 * « Ajouter » beside the title as on the web. Nothing while the module is
 * off; an archived account only shows. The split key is a row of « Plus
 * d’informations » (`SplitKeyRow`, #1547).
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
        <SectionTitle
          end={
            writable && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {data.envelopes.length > 0 && (
                  <PalePill
                    grey
                    icon={ArrowLeftRight}
                    label="Déplacer"
                    onPress={() => open('/deplacer')}
                  />
                )}
                <AddPill
                  label="Nouvelle enveloppe"
                  onPress={() => open('/nouvelle-enveloppe')}
                />
              </View>
            )
          }
        >
          Enveloppes
        </SectionTitle>
        <Shares data={data} />
      </View>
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
          // No ›, as on the web: the amounts line up with « Libre »'s.
          picks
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
