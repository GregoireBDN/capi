import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import {
  changeCut,
  cutsLeft,
  cutSteps,
  REDUCE_STEP_CENTS,
} from '@capi/shared/account-envelopes'
import { takeMissing } from '@capi/shared/amount-shortcut'
import { cutBar } from '@capi/shared/figure-bar'
import { formatBudgetAmount, formatCents } from '@capi/shared/money'
import { cutWords } from '@capi/shared/step-keys'
import { FigureBar } from '#/amount/FigureBar'
import { MoneyCard } from '#/amount/MoneyCard'
import { MoneyPage } from '#/amount/MoneyPage'
import { WithShortcut } from '#/amount/WithShortcut'
import type { AccountEnvelopeDto, AccountEnvelopesDto } from '#/api/types.gen'
import { PanelPage } from '#/ui/PanelPage'
import { EnvelopeDisc } from '#/envelopes/AccountEnvelopes'
import { envelopeBadge } from '#/envelopes/badge'
import { PanelNote } from '#/envelopes/PanelNote'
import { accountEnvelopesQuery, reduceEnvelopes } from '#/envelopes/queries'
import { StepFigure } from '#/envelopes/StepFigure'
import { usePanelSave } from '#/envelopes/use-panel-save'
import { ValueRows } from '#/envelopes/ValueRows'
import { useTheme } from '#/lib/theme'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * « Choisir quoi réduire » (#428; plain rows since #1275, as on the web), a
 * half panel: the balance fell under its envelopes; exactly what is missing
 * is taken from the envelopes picked. A row per envelope with its whole name
 * and what it gives up; it turns to that amount, a page of the same panel
 * (− / + by 10 €, or all that is missing at once); « Valider » or ‹ goes back
 * to the rows, and only once nothing is left to choose « Réduire » works.
 * Nothing is reduced without the owner.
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
  const [openId, setOpenId] = useState<string | null>(null)
  // Kept while the page slides away.
  const [lastId, setLastId] = useState<string | null>(null)
  const left = cutsLeft(cuts, missing)
  const letGo = useUnsaved(left !== missing)
  const { busy, failure, save } = usePanelSave(letGo)
  const shown = held.find((envelope) => envelope.envelopeId === lastId)
  const leftText =
    left > 0 ? `Encore ${formatCents(left)} à choisir` : 'Tout est choisi'
  return (
    <>
      <PanelPages step={openId ? 1 : 0} onStep={() => undefined} locked>
        <PanelPage title="Choisir quoi réduire" foot={110}>
          <T
            size={16.5}
            color={theme.muted}
            tabular
            accessibilityLiveRegion="polite"
            style={{ marginTop: -10, textAlign: 'center' }}
          >
            {leftText}
          </T>
          <ValueRows
            rows={held.map((envelope) => {
              const taken = cuts.get(envelope.envelopeId) ?? 0
              return {
                id: envelope.envelopeId,
                disc: <EnvelopeDisc envelope={envelope} />,
                name: envelope.name,
                value: taken > 0 ? `−${formatCents(taken)}` : '',
                onOpen: () => {
                  setLastId(envelope.envelopeId)
                  setOpenId(envelope.envelopeId)
                },
              }
            })}
          />
        </PanelPage>
        <MoneyPage foot={110}>
          {shown && (
            <CutCard
              envelope={shown}
              cuts={cuts}
              missingCents={missing}
              onCuts={setCuts}
              onBack={() => setOpenId(null)}
            />
          )}
        </MoneyPage>
      </PanelPages>
      {openId ? (
        <SaveDock label="Valider" onSave={() => setOpenId(null)} />
      ) : (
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
      )}
    </>
  )
}

/**
 * What one envelope gives up (#1691): the amount between − and +, a bar of
 * what is found so far among all that is missing, and one key that takes the
 * rest from it.
 */
function CutCard({
  envelope,
  cuts,
  missingCents,
  onCuts,
  onBack,
}: {
  envelope: AccountEnvelopeDto
  cuts: Map<string, number>
  missingCents: number
  onCuts: (cuts: Map<string, number>) => void
  onBack: () => void
}) {
  const theme = useTheme()
  const { envelopeId: id, amountCents: heldCents, name } = envelope
  const cutCents = cuts.get(id) ?? 0
  const leftCents = cutsLeft(cuts, missingCents)
  const of = { id, heldCents, missingCents }
  return (
    <MoneyCard
      badge={envelopeBadge(envelope, theme)}
      name={name}
      gesture="À reprendre"
      onBack={onBack}
    >
      <WithShortcut
        shortcut={takeMissing({ heldCents, cutCents, leftCents })}
        onPress={(cents) => onCuts(new Map(cuts).set(id, cents))}
        bar={
          <FigureBar
            bar={cutBar(missingCents, leftCents)}
            color={theme.primary}
            label="Somme à trouver"
          />
        }
      >
        <StepFigure
          value={formatBudgetAmount(cutCents)}
          {...cutWords(cutSteps(cuts, of), REDUCE_STEP_CENTS, name)}
          onStep={(by) => onCuts(changeCut(cuts, { ...of, up: by === 1 }))}
        />
      </WithShortcut>
    </MoneyCard>
  )
}
