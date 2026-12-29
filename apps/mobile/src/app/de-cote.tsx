import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { Minus, Plus } from 'lucide-react-native'
import { useState } from 'react'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { likelySource, moveError, typedMoveError } from '@capi/shared/envelopes'
import { allOf, envelopeMoveFacts } from '@capi/shared/panel-facts'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { MoneyForm } from '#/amount/MoneyForm'
import { envelopeBadge } from '#/envelopes/badge'
import type { AddOrWithdraw } from '#/envelopes/Hero'
import { accountChoices } from '#/envelopes/MoveParts'
import { envelopeQuery, moveMoney } from '#/envelopes/queries'
import { useFree, useHeld } from '#/envelopes/sources'
import { usePanelSave } from '#/envelopes/use-panel-save'
import { useTheme } from '#/lib/theme'
import { LoadError } from '#/ui/LoadError'
import { Sheet, useUnsaved } from '#/ui/Sheet'

/**
 * « Ajouter » / « Retirer » on an envelope's page (#430, #1632): the envelope
 * on its card with the amount, what it holds and will hold; under it the
 * account with what can be taken there, chosen by itself (the most to add, the most held to withdraw). No
 * balance moves.
 */
export default function MovePanel() {
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>()
  const detail = useQuery(envelopeQuery(id))
  return (
    <Sheet>
      {detail.data ? (
        <Move
          envelope={detail.data}
          mode={mode === 'withdraw' ? 'withdraw' : 'add'}
        />
      ) : (
        detail.isError && (
          <LoadError
            error={detail.error}
            busy={detail.isFetching}
            onRetry={() => void detail.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

/** Where the money comes from: by itself until an account is picked. */
function useSource(envelope: EnvelopeDetailDto, adding: boolean) {
  const free = useFree(adding)
  const held = useHeld(envelope)
  const sources = adding ? free.sources : held
  const ready = !adding || free.ready
  const [picked, setPicked] = useState<string | null>(null)
  // Chosen once the amounts are known.
  const source = ready
    ? (sources.find(({ accountId }) => accountId === picked) ??
      likelySource(sources))
    : undefined
  return { sources, ready, source, pick: setPicked }
}

function Move({
  envelope,
  mode,
}: {
  envelope: EnvelopeDetailDto
  mode: AddOrWithdraw
}) {
  const theme = useTheme()
  const adding = mode === 'add'
  const { sources, ready, source, pick } = useSource(envelope, adding)
  const [amount, setAmount] = useState('')
  const available = source?.cents ?? 0
  const cents = parseEurosToCents(amount)
  const letGo = useUnsaved(amount !== '')
  const { busy, failure, save } = usePanelSave(letGo)

  return (
    <MoneyForm
      badge={envelopeBadge(envelope, theme)}
      name={envelope.name}
      facts={envelopeMoveFacts(mode, { cents: envelope.totalCents }, cents)}
      amount={{
        label: 'Montant',
        value: amount,
        onChange: setAmount,
        before: adding ? '+' : '−',
        autoFocus: true,
        error: ready
          ? (typedMoveError(adding, source, cents) ?? undefined)
          : undefined,
        shortcut: {
          label: allOf(mode, available),
          disabled: available <= 0,
          onPress: () => setAmount(centsToInput(available)),
        },
      }}
      lists={
        sources.length > 0
          ? [
              {
                label: 'Compte',
                value: source?.accountId ?? null,
                onChange: (accountId) => {
                  pick(accountId)
                  setAmount('')
                },
                choices: accountChoices(
                  sources,
                  adding ? 'disponibles' : 'de côté',
                  theme,
                ),
              },
            ]
          : []
      }
      refusal={failure ?? null}
      save={{
        icon: adding ? Plus : Minus,
        label: adding ? 'Ajouter' : 'Retirer',
        busy,
        disabled: !ready || moveError(adding, source, cents) !== null,
        onSave: () => {
          if (!source || cents === null) return
          void save(
            () =>
              moveMoney({
                accountId: source.accountId,
                fromEnvelopeId: adding ? null : envelope.id,
                toEnvelopeId: adding ? envelope.id : null,
                amountCents: cents,
              }),
            adding ? 'Ajouté' : 'Retiré',
          )
        },
      }}
    />
  )
}
