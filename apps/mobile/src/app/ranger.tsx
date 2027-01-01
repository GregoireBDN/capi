import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import {
  firstParts,
  OFFER_LABELS,
  offerAmount,
  offerChoices,
  offerItems,
  offerWhere,
  partLimit,
  partShares,
  partsTotal,
  signedOffer,
  steppedPart,
  typedPart,
} from '@capi/shared/offers'
import type { OfferItem } from '@capi/shared/offers'
import type { EnvelopeOfferDto, EnvelopeSummaryDto } from '#/api/types.gen'
import { PanelPage } from '#/ui/PanelPage'
import { EnvelopeDisc, FreeDisc } from '#/envelopes/AccountEnvelopes'
import { shadeColor } from '#/envelopes/EnvelopesGauge'
import { useAccountName } from '#/envelopes/Offers'
import { PanelNote } from '#/ui/PanelNote'
import {
  applySplit,
  attachToEnvelope,
  dismissOffer,
  offersQuery,
} from '#/envelopes/queries'
import { StepRow } from '#/envelopes/StepRow'
import { usePanelSave } from '#/envelopes/use-panel-save'
import { shortDay } from '#/lib/days'
import { envelopesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { KeyboardDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { SplitBar } from '#/ui/SplitBar'
import { T } from '#/ui/T'

type Item = OfferItem<EnvelopeOfferDto>

/**
 * « Ranger » (#428), a half panel on one « À ranger » row: the amount cut
 * among envelopes on a bar, each envelope's part set by − / +, « Ranger »
 * and « Non, laisser ». A saving opens on the account's split key; money
 * out comes from one envelope. Nothing is attached without « Ranger ».
 */
export default function RangePanel() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const offers = useQuery(offersQuery)
  const all = useQuery(envelopesQuery)
  const failed = offers.isError ? offers : all.isError ? all : null
  // Kept once found: the offer leaves the list as soon as it is ranged.
  const [found, setFound] = useState<Item>()
  const item =
    found ??
    (offers.data &&
      offerItems(offers.data).find(
        (each) => each.offer.transaction.transactionId === id,
      ))
  if (item && !found) setFound(item)
  return (
    <Sheet>
      {item && all.data ? (
        <Range item={item} all={all.data} />
      ) : failed ? (
        <LoadError
          error={failed.error}
          busy={failed.isFetching}
          onRetry={() => void failed.refetch()}
        />
      ) : (
        offers.data && (
          <PanelPage title="Déjà rangé">
            <T size={16.5}>Ce mouvement n’est plus à ranger.</T>
          </PanelPage>
        )
      )}
    </Sheet>
  )
}

function Range({
  item,
  all,
}: {
  item: Item
  all: readonly EnvelopeSummaryDto[]
}) {
  const theme = useTheme()
  const accountName = useAccountName()
  const [parts, setParts] = useState(() => firstParts(item))
  const letGo = useUnsaved(false)
  const { busy, failure, save } = usePanelSave(letGo)
  const { transactionId, bookingDate } = item.offer.transaction
  const incoming = item.kind === 'saving'
  const amount = offerAmount(item.offer)
  const total = partsTotal(parts)
  const byId = new Map(all.map((envelope) => [envelope.id, envelope]))
  const choices = offerChoices(
    item,
    all.map((envelope) => envelope.id),
  ).flatMap((envelopeId) => byId.get(envelopeId) ?? [])
  const shares = partShares(parts)
  const send = () => {
    if (incoming) return applySplit(transactionId, shares)
    return attachToEnvelope(shares[0], transactionId)
  }
  return (
    <>
      <PanelPage title={`Ranger ${signedOffer(item)}`} foot={150}>
        <T size={16.5} color={theme.muted} style={{ marginTop: -8 }}>
          {OFFER_LABELS[item.kind]} · {shortDay(bookingDate)} ·{' '}
          {offerWhere(item, accountName)}
        </T>
        <SplitBar
          height={14}
          total={amount}
          label={`${formatWholeEuros(total)} rangés sur ${formatWholeEuros(amount)}`}
          parts={shares.map(({ envelopeId, amountCents }, place) => ({
            key: envelopeId,
            value: amountCents,
            color: shadeColor(place, theme),
          }))}
        />
        <Card style={{ padding: 6 }}>
          {choices.map((envelope) => {
            const cents = parts.get(envelope.id)
            const limit = partLimit(item, parts, envelope.id)
            const place = shares.findIndex(
              (share) => share.envelopeId === envelope.id,
            )
            return (
              <StepRow
                key={envelope.id}
                stacked
                disc={
                  <EnvelopeDisc
                    envelope={envelope}
                    solid={place < 0 ? undefined : shadeColor(place, theme)}
                  />
                }
                name={envelope.name}
                note={incoming ? undefined : `${formatCents(limit)} au plus`}
                value={cents === undefined ? '—' : formatCents(cents)}
                less={{
                  label: `Moins pour ${envelope.name}`,
                  off: cents === undefined,
                }}
                more={{
                  label: `Plus pour ${envelope.name}`,
                  off: limit <= (cents ?? 0),
                }}
                onStep={(direction) =>
                  setParts(
                    steppedPart(item, parts, { id: envelope.id, direction }),
                  )
                }
                onType={(cents) =>
                  setParts(
                    // Money out is paid by one envelope only.
                    typedPart(item, incoming ? parts : new Map(), {
                      id: envelope.id,
                      cents,
                    }),
                  )
                }
              />
            )
          })}
          <StepRow
            disc={<FreeDisc />}
            name={incoming ? 'Libre' : 'Hors enveloppe'}
            value={formatCents(amount - total)}
          />
        </Card>
      </PanelPage>
      <KeyboardDock>
        <PanelNote>{failure}</PanelNote>
        <Button
          icon={Check}
          label={`Ranger ${formatCents(total)}`}
          busy={busy}
          disabled={total === 0}
          onPress={() => void save(send, 'Rangé')}
        />
        <Button
          kind="quiet"
          label="Non, laisser"
          disabled={busy}
          onPress={() =>
            void save(() => dismissOffer(transactionId), 'Laissé libre')
          }
        />
      </KeyboardDock>
    </>
  )
}
