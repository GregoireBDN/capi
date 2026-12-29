import { useQuery } from '@tanstack/react-query'
import { PiggyBank } from 'lucide-react-native'
import { useState } from 'react'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { currentDay } from '@capi/shared/calendar'
import { likelySource, moveError, nothingToTake } from '@capi/shared/envelopes'
import { formatCents } from '@capi/shared/money'
import { yearFacts } from '@capi/shared/panel-facts'
import {
  setAsidePlan,
  YEAR_ENVELOPE,
  yearDueDate,
  yearEnvelope,
} from '@capi/shared/set-aside'
import { yearAhead } from '@capi/shared/year-ahead'
import type { YearAhead } from '@capi/shared/year-ahead'
import type { EnvelopeSummaryDto } from '#/api/types.gen'
import { MoneyForm } from '#/amount/MoneyForm'
import { envelopeBadge } from '#/envelopes/badge'
import { accountChoices } from '#/envelopes/MoveParts'
import { moveMoney, removeEnvelope } from '#/envelopes/queries'
import { useFree } from '#/envelopes/sources'
import { usePanelSave } from '#/envelopes/use-panel-save'
import { envelopesQuery } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { createEnvelope } from '#/reserves/queries'
import { itemsQuery } from '#/subscriptions/queries'
import { LoadError } from '#/ui/LoadError'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { toast, toastFailed } from '#/ui/Toast'

/**
 * « Mettre de côté » (#1250), a half panel from « L'année qui vient »: the
 * amount to add now, already typed on the envelope's card (#1632), from the
 * account with the most money outside its envelopes.
 * The envelope « Grosses échéances » is created the first time, with the
 * year as its target, then topped up; « Annuler » in the toast undoes it.
 */
export default function SetAsidePanel() {
  const list = useQuery(itemsQuery)
  const all = useQuery(envelopesQuery)
  const failed = list.isError ? list : all.isError ? all : null
  return (
    <Sheet>
      {list.data && all.data ? (
        <SetAside
          year={yearAhead(list.data, currentDay())}
          envelope={yearEnvelope(all.data)}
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

/** Puts the money in and answers how to take it back. */
async function setAside(
  year: YearAhead,
  envelope: EnvelopeSummaryDto | null,
  move: { accountId: string; amountCents: number },
): Promise<() => Promise<unknown>> {
  if (!envelope) {
    const created = await createEnvelope({
      ...YEAR_ENVELOPE,
      targetCents: year.totalCents,
      dueDate: yearDueDate(year),
      start: [move],
    })
    return () => removeEnvelope(created.id)
  }
  const into = { ...move, fromEnvelopeId: null, toEnvelopeId: envelope.id }
  await moveMoney(into)
  return () =>
    moveMoney({ ...move, fromEnvelopeId: envelope.id, toEnvelopeId: null })
}

function SetAside({
  year,
  envelope,
}: {
  year: YearAhead
  envelope: EnvelopeSummaryDto | null
}) {
  const theme = useTheme()
  // Read once: the plan must not move under the amount while it saves.
  const [plan] = useState(() => setAsidePlan(year, envelope?.totalCents ?? 0))
  const free = useFree(true)
  const [picked, setPicked] = useState<string | null>(null)
  const [typed, setTyped] = useState<string | null>(null)
  const source = free.ready
    ? (free.sources.find(({ accountId }) => accountId === picked) ??
      likelySource(free.sources))
    : undefined
  const available = source?.cents ?? 0
  // Until something is typed: the plan's amount, or all the account has.
  const amount =
    typed ??
    (available > 0 ? centsToInput(Math.min(plan.nowCents, available)) : '')
  const cents = parseEurosToCents(amount)
  const letGo = useUnsaved(typed !== null)
  const { busy, failure, save } = usePanelSave(letGo)
  const onSave = () => {
    let undo: (() => Promise<unknown>) | undefined
    void save(
      async () => {
        if (!source || cents === null) return
        undo = await setAside(year, envelope, {
          accountId: source.accountId,
          amountCents: cents,
        })
      },
      `${formatCents(cents ?? 0)} de côté`,
    ).then(() => {
      if (!undo) return
      const back = undo
      toast({
        text: `${formatCents(cents ?? 0)} de côté`,
        action: {
          label: 'Annuler',
          run: () =>
            void back().catch((problem: unknown) =>
              toastFailed(saveFailure(problem)),
            ),
        },
      })
    })
  }
  return (
    <MoneyForm
      badge={envelopeBadge(envelope ?? YEAR_ENVELOPE, theme)}
      name={envelope?.name ?? YEAR_ENVELOPE.name}
      facts={yearFacts(year, plan)}
      amount={{
        label: 'Montant',
        value: amount,
        onChange: setTyped,
        before: '+',
        error: free.ready
          ? (nothingToTake(true, source) ?? undefined)
          : undefined,
        most: { cents: source ? available : null, where: source?.name },
      }}
      lists={
        free.sources.length > 0
          ? [
              {
                label: 'Compte',
                value: source?.accountId ?? null,
                onChange: (accountId) => {
                  setPicked(accountId)
                  setTyped(null)
                },
                choices: accountChoices(free.sources, 'disponibles', theme),
              },
            ]
          : []
      }
      refusal={failure ?? null}
      save={{
        icon: PiggyBank,
        label: 'Mettre de côté',
        busy,
        disabled: !free.ready || moveError(true, source, cents) !== null,
        onSave,
      }}
    />
  )
}
