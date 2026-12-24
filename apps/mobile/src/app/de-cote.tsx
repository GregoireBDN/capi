import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Landmark, Minus, Plus } from 'lucide-react-native'
import { useState } from 'react'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { likelySource, moveError } from '@capi/shared/envelopes'
import { formatCents } from '@capi/shared/money'
import { AmountField } from '#/add/AmountField'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { PanelPage } from '#/budget/PanelPage'
import type { AddOrWithdraw } from '#/envelopes/Hero'
import { envelopeQuery, moveMoney } from '#/envelopes/queries'
import { useFree, useHeld } from '#/envelopes/sources'
import type { Source } from '#/envelopes/sources'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { KeyboardDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

/**
 * « Ajouter » / « Retirer » on an envelope's page (#430), a half panel: an
 * amount, on the account chosen by itself (the most « libre » to add, the
 * most held to withdraw), a row per account to change it. No balance moves.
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

/**
 * « Ajouter » / « Retirer » pressed: `send` answers false when something is
 * missing, which only shows why; a save that worked closes the panel.
 */
function useSave(send: () => Promise<boolean>) {
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  async function save() {
    setTried(true)
    setBusy(true)
    setFailure(undefined)
    try {
      if (await send()) {
        haptic.done()
        return router.back()
      }
      haptic.refused()
    } catch (problem) {
      haptic.refused()
      setFailure(saveFailure(problem))
    }
    setBusy(false)
  }
  return { save, busy, tried, failure }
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
  const free = useFree(adding)
  const held = useHeld(envelope)
  const sources = adding ? free.sources : held
  const ready = !adding || free.ready
  const [picked, setPicked] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  // Chosen by itself once the amounts are known.
  const source = ready
    ? (sources.find(({ accountId }) => accountId === picked) ??
      likelySource(sources))
    : undefined
  const cents = parseEurosToCents(amount)
  const error = ready ? moveError(adding, source, cents) : null
  const letGo = useUnsaved(amount !== '')
  const { save, busy, tried, failure } = useSave(async () => {
    if (!ready || error || !source || cents === null) return false
    await moveMoney({
      accountId: source.accountId,
      fromEnvelopeId: adding ? null : envelope.id,
      toEnvelopeId: adding ? envelope.id : null,
      amountCents: cents,
    })
    toast({ text: adding ? 'Ajouté' : 'Retiré' })
    letGo()
    return true
  })

  return (
    <>
      <PanelPage title={adding ? 'Ajouter' : 'Retirer'} foot={110}>
        <T size={16.5} color={theme.muted} style={{ marginTop: -8 }}>
          {adding
            ? 'Pris sur le « libre ». Le solde ne change pas.'
            : 'Rendu au « libre ». Le solde ne change pas.'}
        </T>
        <AmountCard
          value={amount}
          onChange={setAmount}
          refused={tried && error !== null}
        />
        <Button
          kind="quiet"
          label="Tout"
          disabled={!source || source.cents <= 0}
          onPress={() => {
            haptic.key()
            if (source) setAmount(centsToInput(source.cents))
          }}
        />
        {sources.length > 0 && (
          <Accounts
            sources={sources}
            word={adding ? 'libres' : 'de côté'}
            value={source?.accountId ?? null}
            onChange={(accountId) => {
              setPicked(accountId)
              setAmount('')
            }}
          />
        )}
      </PanelPage>
      <MoveDock
        adding={adding}
        said={failure ?? (tried ? error : null)}
        busy={busy}
        onSave={() => void save()}
      />
    </>
  )
}

/** The amount typed, big, on its card. */
function AmountCard({
  value,
  onChange,
  refused,
}: {
  value: string
  onChange: (value: string) => void
  refused: boolean
}) {
  const theme = useTheme()
  return (
    <Card
      style={{
        paddingVertical: 14,
        paddingHorizontal: 16,
        gap: 6,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AmountField
        label="Montant"
        value={value}
        onChange={onChange}
        size={48}
        color={refused ? theme.destructive : theme.foreground}
        autoFocus
      />
      <T
        size={48}
        weight="figure"
        color={theme.muted}
        maxFontSizeMultiplier={1}
      >
        €
      </T>
    </Card>
  )
}

/** The key at the panel's foot, and why it refused over it. */
function MoveDock({
  adding,
  said,
  busy,
  onSave,
}: {
  adding: boolean
  said: string | null
  busy: boolean
  onSave: () => void
}) {
  const theme = useTheme()
  return (
    <KeyboardDock>
      {said && (
        <T
          size={16.5}
          color={theme.destructive}
          accessibilityLiveRegion="polite"
          style={{ textAlign: 'center' }}
        >
          {said}
        </T>
      )}
      <Button
        icon={adding ? Plus : Minus}
        label={adding ? 'Ajouter' : 'Retirer'}
        busy={busy}
        onPress={onSave}
      />
    </KeyboardDock>
  )
}

/**
 * The account (#430, the owner: « une liste, avec les badges »): a row per
 * account with its kind's disc and what can be taken there.
 */
function Accounts({
  sources,
  word,
  value,
  onChange,
}: {
  sources: readonly Source[]
  /** What the amount of a row is: « libres », « de côté ». */
  word: string
  value: string | null
  onChange: (accountId: string) => void
}) {
  const theme = useTheme()
  return (
    <Card style={{ padding: 6 }}>
      <ChoiceRows
        value={value}
        onChange={onChange}
        options={sources.map((source) => {
          const look = source.type ? ACCOUNT_ICONS[source.type] : null
          return {
            value: source.accountId,
            label: source.name,
            icon: look?.icon ?? Landmark,
            color: look ? theme[look.tone] : theme.muted,
            note: `${formatCents(source.cents)} ${word}`,
            disabled: source.cents <= 0,
          }
        })}
      />
    </Card>
  )
}
