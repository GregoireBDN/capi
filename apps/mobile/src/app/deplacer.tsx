import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { ArrowLeftRight } from 'lucide-react-native'
import { useState } from 'react'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { FREE, moveBetweenError } from '@capi/shared/account-envelopes'
import { formatCents } from '@capi/shared/money'
import type { AccountEnvelopesDto, EnvelopeSummaryDto } from '#/api/types.gen'
import { PanelPage } from '#/budget/PanelPage'
import { AmountCard } from '#/envelopes/MoveParts'
import { PanelNote } from '#/envelopes/PanelNote'
import { accountEnvelopesQuery, moveMoney } from '#/envelopes/queries'
import { usePanelSave } from '#/envelopes/use-panel-save'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { envelopesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { KeyboardDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { SectionTitle } from '#/ui/SectionTitle'
import { Sheet, useUnsaved } from '#/ui/Sheet'

/**
 * « Déplacer » (#428), a half panel: money moves between an envelope and
 * « libre » or another envelope, on one account; the balance does not
 * change. `?account=` is the account, `?from=` the envelope it leaves.
 */
export default function MoveBetweenPanel() {
  const { account, from } = useLocalSearchParams<{
    account: string
    from?: string
  }>()
  const split = useQuery(accountEnvelopesQuery(account))
  const all = useQuery(envelopesQuery)
  const failed = split.isError ? split : all.isError ? all : null
  return (
    <Sheet>
      {split.data && all.data ? (
        <MoveBetween split={split.data} all={all.data} first={from ?? null} />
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

/** « De » and « Vers » as the rows of a choice, « Libre » last. */
function useEnds(
  split: AccountEnvelopesDto,
  all: readonly EnvelopeSummaryDto[],
  from: string | null,
) {
  const theme = useTheme()
  const look = (own: { icon: string | null; color: string | null }) => ({
    icon: categoryIcon(own.icon ?? 'piggy-bank'),
    color: own.color ?? theme.primary,
  })
  const libre = { value: FREE, label: 'Libre', icon: ArrowLeftRight }
  const free = Math.max(0, split.freeCents ?? 0)
  const held = new Map(
    split.envelopes.map((own) => [own.envelopeId, own.amountCents]),
  )
  const sources = [
    ...split.envelopes.map((own) => ({
      value: own.envelopeId,
      label: own.name,
      note: formatCents(own.amountCents),
      disabled: own.amountCents <= 0,
      ...look(own),
    })),
    {
      ...libre,
      color: theme.muted,
      note: formatCents(split.freeCents ?? 0),
      disabled: free <= 0,
    },
  ]
  const targets = [
    ...all
      .filter((own) => own.id !== from)
      .map((own) => ({
        value: own.id,
        label: own.name,
        note: held.has(own.id) ? formatCents(held.get(own.id) ?? 0) : undefined,
        ...look(own),
      })),
    ...(from === FREE ? [] : [{ ...libre, color: theme.muted }]),
  ]
  const available = from === FREE ? free : (held.get(from ?? '') ?? 0)
  return { sources, targets, available }
}

function MoveBetween({
  split,
  all,
  first,
}: {
  split: AccountEnvelopesDto
  all: readonly EnvelopeSummaryDto[]
  first: string | null
}) {
  const [from, setFrom] = useState(first)
  const [to, setTo] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [tried, setTried] = useState(false)
  const { sources, targets, available } = useEnds(split, all, from)
  const cents = parseEurosToCents(amount)
  const error = moveBetweenError({ from, to, cents, availableCents: available })
  const letGo = useUnsaved(amount !== '' || to !== null)
  const { busy, failure, save } = usePanelSave(letGo)

  function submit() {
    setTried(true)
    if (error || cents === null) return haptic.refused()
    void save(
      () =>
        moveMoney({
          accountId: split.accountId,
          fromEnvelopeId: from === FREE ? null : from,
          toEnvelopeId: to === FREE ? null : to,
          amountCents: cents,
        }),
      'Argent déplacé',
    )
  }

  return (
    <>
      <PanelPage title="Déplacer" foot={110}>
        <SectionTitle>De</SectionTitle>
        <Card style={{ padding: 6 }}>
          <ChoiceRows
            value={from}
            onChange={(next) => {
              setFrom(next)
              if (next === to) setTo(null)
            }}
            options={sources}
          />
        </Card>
        <SectionTitle>Vers</SectionTitle>
        <Card style={{ padding: 6 }}>
          <ChoiceRows value={to} onChange={setTo} options={targets} />
        </Card>
        <AmountCard
          value={amount}
          onChange={setAmount}
          refused={tried && cents !== null && cents > available}
        />
        <Button
          kind="quiet"
          label="Tout"
          disabled={available <= 0}
          onPress={() => {
            haptic.key()
            setAmount(centsToInput(available))
          }}
        />
      </PanelPage>
      <KeyboardDock>
        <PanelNote>{failure ?? (tried ? error : null)}</PanelNote>
        <Button
          icon={ArrowLeftRight}
          label="Déplacer"
          busy={busy}
          onPress={submit}
        />
      </KeyboardDock>
    </>
  )
}
