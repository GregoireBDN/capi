import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { ArrowLeftRight, Mail } from 'lucide-react-native'
import { useState } from 'react'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { FREE, moveBetweenError } from '@capi/shared/account-envelopes'
import { tooMuch } from '@capi/shared/envelopes'
import { formatCents } from '@capi/shared/money'
import { allOf, envelopeMoveFacts } from '@capi/shared/panel-facts'
import type { AccountEnvelopesDto, EnvelopeSummaryDto } from '#/api/types.gen'
import { MoneyForm } from '#/amount/MoneyForm'
import { envelopeBadge, LIBRE } from '#/envelopes/badge'
import { accountEnvelopesQuery, moveMoney } from '#/envelopes/queries'
import { usePanelSave } from '#/envelopes/use-panel-save'
import { envelopesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { LoadError } from '#/ui/LoadError'
import { Sheet, useUnsaved } from '#/ui/Sheet'

/**
 * « Déplacer » (#428), a half panel: money moves between an envelope and
 * « libre » or another envelope, on one account; the balance does not
 * change. The card is what it leaves (#1632): `?from=`, or the fullest
 * envelope of the account (`?account=`) until another is chosen.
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
        <MoveBetween
          split={split.data}
          all={all.data}
          first={from ?? fullest(split.data)}
        />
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
  from: string,
) {
  const theme = useTheme()
  const free = Math.max(0, split.freeCents ?? 0)
  const held = new Map(
    split.envelopes.map((own) => [own.envelopeId, own.amountCents]),
  )
  const sources = [
    ...split.envelopes.map((own) => ({
      value: own.envelopeId,
      label: own.name,
      note: `${formatCents(own.amountCents)} de côté`,
      disabled: own.amountCents <= 0,
      ...envelopeBadge(own, theme),
    })),
    {
      ...LIBRE,
      color: theme.muted,
      note: `${formatCents(split.freeCents ?? 0)} disponibles`,
      disabled: free <= 0,
    },
  ]
  const targets = [
    ...all
      .filter((own) => own.id !== from)
      .map((own) => ({
        value: own.id,
        label: own.name,
        note: held.has(own.id)
          ? `${formatCents(held.get(own.id) ?? 0)} de côté`
          : undefined,
        ...envelopeBadge(own, theme),
      })),
    ...(from === FREE ? [] : [{ ...LIBRE, color: theme.muted }]),
  ]
  const available = from === FREE ? free : (held.get(from) ?? 0)
  return { sources, targets, available }
}

function MoveBetween({
  split,
  all,
  first,
}: {
  split: AccountEnvelopesDto
  all: readonly EnvelopeSummaryDto[]
  first: string
}) {
  const theme = useTheme()
  const [from, setFrom] = useState(first)
  const [to, setTo] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const { sources, targets, available } = useEnds(split, all, from)
  const left = sources.find(({ value }) => value === from) ?? LIBRE
  const cents = parseEurosToCents(amount)
  const error = moveBetweenError({ from, to, cents, availableCents: available })
  const letGo = useUnsaved(amount !== '' || to !== null)
  const { busy, failure, save } = usePanelSave(letGo)

  return (
    <MoneyForm
      badge={{ color: theme.muted, ...left }}
      name={left.label}
      facts={envelopeMoveFacts(
        'move',
        { cents: available, free: from === FREE },
        cents,
      )}
      amount={{
        label: 'Montant',
        value: amount,
        onChange: setAmount,
        error: tooMuch(cents, available) ?? undefined,
        shortcut: {
          label: allOf('move', available),
          disabled: available <= 0,
          onPress: () => setAmount(centsToInput(available)),
        },
      }}
      lists={[
        {
          label: 'De',
          value: from,
          choices: sources,
          onChange: (next) => {
            setFrom(next)
            if (next === to) setTo(null)
          },
        },
        {
          label: 'Vers',
          value: to,
          none: { value: null, hint: 'Choisir une enveloppe', icon: Mail },
          choices: targets,
          onChange: setTo,
        },
      ]}
      refusal={failure ?? null}
      save={{
        icon: ArrowLeftRight,
        label: 'Déplacer',
        busy,
        disabled: error !== null,
        onSave: () => {
          if (cents === null) return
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
        },
      }}
    />
  )
}

/** The envelopes come largest first; « Libre » when none holds anything. */
function fullest({ envelopes }: AccountEnvelopesDto): string {
  return envelopes.find((own) => own.amountCents > 0)?.envelopeId ?? FREE
}
