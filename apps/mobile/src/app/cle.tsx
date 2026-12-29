import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import {
  changeKey,
  KEY_STEP_BP,
  keyFree,
  keyShares,
} from '@capi/shared/account-envelopes'
import { formatBasisPoints } from '@capi/shared/envelopes'
import { keyBar } from '@capi/shared/figure-bar'
import { stepWords } from '@capi/shared/step-keys'
import { FigureBar } from '#/amount/FigureBar'
import { MoneyCard } from '#/amount/MoneyCard'
import { MoneyPage } from '#/amount/MoneyPage'
import type { AccountEnvelopesDto, EnvelopeSummaryDto } from '#/api/types.gen'
import { PanelPage } from '#/budget/PanelPage'
import { EnvelopeDisc, FreeDisc } from '#/envelopes/AccountEnvelopes'
import { envelopeBadge } from '#/envelopes/badge'
import { PanelNote } from '#/envelopes/PanelNote'
import { accountEnvelopesQuery, saveSplitKey } from '#/envelopes/queries'
import { StepFigure } from '#/envelopes/StepFigure'
import { usePanelSave } from '#/envelopes/use-panel-save'
import { ValueRows } from '#/envelopes/ValueRows'
import { envelopesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'

const STEP = stepWords(formatBasisPoints(KEY_STEP_BP))

/**
 * « Clé de répartition » (#428; plain rows since #1275, as on the web), a
 * half panel: each envelope's share of every saving on this account, a row
 * each with its whole name, « Libre » what is left. A row turns to its
 * share, a page of the same panel (− / + by 5 %); ‹ goes back to the rows,
 * where « Enregistrer » keeps the key. Applied as an offer on each saving,
 * never by itself.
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
  const [openId, setOpenId] = useState<string | null>(null)
  // Kept while the page slides away.
  const [lastId, setLastId] = useState<string | null>(null)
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
  const shown = envelopes.find((envelope) => envelope.id === lastId)
  const share = shown ? (key.get(shown.id) ?? 0) : 0
  return (
    <>
      <PanelPages step={openId ? 1 : 0} onStep={() => undefined} locked>
        <PanelPage title="Clé de répartition" foot={110}>
          {envelopes.length === 0 ? (
            <T size={16.5} color={theme.muted}>
              Créez d’abord une enveloppe.
            </T>
          ) : (
            <ValueRows
              rows={[
                ...envelopes.map((envelope) => ({
                  id: envelope.id,
                  disc: <EnvelopeDisc envelope={envelope} />,
                  name: envelope.name,
                  value: formatBasisPoints(key.get(envelope.id) ?? 0),
                  onOpen: () => {
                    setLastId(envelope.id)
                    setOpenId(envelope.id)
                  },
                })),
                {
                  id: 'free',
                  disc: <FreeDisc />,
                  name: 'Libre',
                  value: formatBasisPoints(free),
                },
              ]}
            />
          )}
        </PanelPage>
        <MoneyPage foot={110}>
          {shown && (
            <MoneyCard
              badge={envelopeBadge(shown, theme)}
              name={shown.name}
              onBack={() => setOpenId(null)}
            >
              <StepFigure
                value={formatBasisPoints(share)}
                less={{ label: STEP.less, off: share === 0 }}
                more={{ label: STEP.more, off: free === 0 }}
                onStep={(direction) =>
                  setKey(changeKey(key, shown.id, direction * KEY_STEP_BP))
                }
              />
              <FigureBar
                bar={keyBar(free)}
                color={theme.primary}
                label="Clé de répartition"
              />
            </MoneyCard>
          )}
        </MoneyPage>
      </PanelPages>
      {openId ? (
        <SaveDock label="Valider" onSave={() => setOpenId(null)} />
      ) : (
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
      )}
    </>
  )
}
