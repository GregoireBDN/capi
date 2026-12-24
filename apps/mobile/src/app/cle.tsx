import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import {
  changeKey,
  KEY_EXAMPLE_CENTS,
  KEY_STEP_BP,
  keyExample,
  keyExampleFree,
  keyFree,
  keyShares,
} from '@capi/shared/account-envelopes'
import { formatBasisPoints } from '@capi/shared/envelopes'
import { formatWholeEuros } from '@capi/shared/money'
import type { AccountEnvelopesDto, EnvelopeSummaryDto } from '#/api/types.gen'
import { PanelPage } from '#/budget/PanelPage'
import { EnvelopeDisc, FreeDisc } from '#/envelopes/AccountEnvelopes'
import { PanelNote } from '#/envelopes/PanelNote'
import { accountEnvelopesQuery, saveSplitKey } from '#/envelopes/queries'
import { StepRow } from '#/envelopes/StepRow'
import { usePanelSave } from '#/envelopes/use-panel-save'
import { envelopesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * « Clé de répartition » (#428), a half panel: each envelope's share of
 * every saving on this account, − / + by 5 %, « Libre » what is left.
 * Applied as an offer on each saving, never by itself.
 */
export default function SplitKeyPanel() {
  const { account } = useLocalSearchParams<{ account: string }>()
  const split = useQuery(accountEnvelopesQuery(account))
  const all = useQuery(envelopesQuery)
  const failed = split.isError ? split : all.isError ? all : null
  return (
    <Sheet>
      {split.data && all.data ? (
        <Key split={split.data} all={all.data} />
      ) : (
        failed && (
          <LoadError
            error={failed.error}
            busy={failed.isFetching}
            onRetry={() => void failed.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

function Key({
  split,
  all,
}: {
  split: AccountEnvelopesDto
  all: readonly EnvelopeSummaryDto[]
}) {
  const theme = useTheme()
  const stored = new Map(
    split.splitKey.map((share) => [share.envelopeId, share.basisPoints]),
  )
  const [key, setKey] = useState(stored)
  const changed =
    JSON.stringify(keyShares(key)) !== JSON.stringify(keyShares(stored))
  const letGo = useUnsaved(changed)
  const { busy, failure, save } = usePanelSave(letGo)
  // The account's envelopes first, then the others.
  const here = new Set(split.envelopes.map((own) => own.envelopeId))
  const envelopes = [...all].sort(
    (a, b) => Number(here.has(b.id)) - Number(here.has(a.id)),
  )
  const free = keyFree(key)
  return (
    <>
      <PanelPage title="Clé de répartition" foot={110}>
        <T size={16.5} color={theme.muted} style={{ marginTop: -8 }}>
          Pour {formatWholeEuros(KEY_EXAMPLE_CENTS)} épargnés sur ce compte
        </T>
        {envelopes.length === 0 ? (
          <T size={16.5} color={theme.muted}>
            Créez d’abord une enveloppe.
          </T>
        ) : (
          <Card style={{ padding: 6 }}>
            {envelopes.map((envelope) => {
              const bp = key.get(envelope.id) ?? 0
              return (
                <StepRow
                  key={envelope.id}
                  disc={<EnvelopeDisc envelope={envelope} />}
                  name={envelope.name}
                  note={formatWholeEuros(keyExample(bp))}
                  value={formatBasisPoints(bp)}
                  less={{ label: `Moins pour ${envelope.name}`, off: bp === 0 }}
                  more={{
                    label: `Plus pour ${envelope.name}`,
                    off: free === 0,
                  }}
                  onStep={(direction) =>
                    setKey(changeKey(key, envelope.id, direction * KEY_STEP_BP))
                  }
                />
              )
            })}
            <StepRow
              disc={<FreeDisc />}
              name="Libre"
              note={formatWholeEuros(keyExampleFree(key))}
              value={formatBasisPoints(free)}
            />
          </Card>
        )}
      </PanelPage>
      <SaveDock
        onSave={() =>
          void save(
            () => saveSplitKey(split.accountId, keyShares(key)),
            'Clé enregistrée',
          )
        }
        busy={busy}
        disabled={!changed}
        above={<PanelNote>{failure}</PanelNote>}
      />
    </>
  )
}
