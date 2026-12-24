import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { changeCut, cutsLeft } from '@capi/shared/account-envelopes'
import { formatCents } from '@capi/shared/money'
import type { AccountEnvelopesDto } from '#/api/types.gen'
import { PanelPage } from '#/budget/PanelPage'
import { EnvelopeDisc } from '#/envelopes/AccountEnvelopes'
import { PanelNote } from '#/envelopes/PanelNote'
import { accountEnvelopesQuery, reduceEnvelopes } from '#/envelopes/queries'
import { StepRow } from '#/envelopes/StepRow'
import { usePanelSave } from '#/envelopes/use-panel-save'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * « Choisir quoi réduire » (#428), a half panel: the balance fell under its
 * envelopes; exactly what is missing is taken from the envelopes picked
 * (− / + by 10 €), and only then « Réduire » works. Nothing is reduced
 * without the owner.
 */
export default function ReducePanel() {
  const { account } = useLocalSearchParams<{ account: string }>()
  const split = useQuery(accountEnvelopesQuery(account))
  return (
    <Sheet>
      {split.data ? (
        // What is missing when it opened: saving refreshes the account under it.
        <Reduce split={split.data} />
      ) : (
        split.isError && (
          <LoadError
            error={split.error}
            busy={split.isFetching}
            onRetry={() => void split.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

function Reduce({ split }: { split: AccountEnvelopesDto }) {
  const theme = useTheme()
  const [missing] = useState(split.shortfallCents)
  const [held] = useState(split.envelopes.filter((own) => own.amountCents > 0))
  const [cuts, setCuts] = useState(new Map<string, number>())
  const left = cutsLeft(cuts, missing)
  const letGo = useUnsaved(left !== missing)
  const { busy, failure, save } = usePanelSave(letGo)
  return (
    <>
      <PanelPage title="Choisir quoi réduire" foot={110}>
        <T size={16.5} color={theme.muted} style={{ marginTop: -8 }}>
          {left > 0
            ? `Encore ${formatCents(left)} à choisir`
            : `${formatCents(missing)} choisis`}
        </T>
        <Card style={{ padding: 6 }}>
          {held.map((envelope) => {
            const cut = cuts.get(envelope.envelopeId) ?? 0
            const own = {
              id: envelope.envelopeId,
              heldCents: envelope.amountCents,
            }
            return (
              <StepRow
                key={envelope.envelopeId}
                disc={<EnvelopeDisc envelope={envelope} />}
                name={envelope.name}
                note={`${formatCents(envelope.amountCents)} → ${formatCents(envelope.amountCents - cut)}`}
                value={`−${formatCents(cut)}`}
                stacked
                less={{
                  label: `Réduire moins ${envelope.name}`,
                  off: cut === 0,
                }}
                more={{
                  label: `Réduire plus ${envelope.name}`,
                  off: left === 0 || cut >= envelope.amountCents,
                }}
                onStep={(direction) =>
                  setCuts(
                    changeCut(cuts, {
                      ...own,
                      up: direction === 1,
                      missingCents: missing,
                    }),
                  )
                }
              />
            )
          })}
        </Card>
      </PanelPage>
      <SaveDock
        label="Réduire"
        onSave={() =>
          void save(
            () => reduceEnvelopes(split.accountId, cuts),
            'Enveloppes réduites',
          )
        }
        busy={busy}
        disabled={left !== 0 || missing === 0}
        above={<PanelNote>{failure}</PanelNote>}
      />
    </>
  )
}
