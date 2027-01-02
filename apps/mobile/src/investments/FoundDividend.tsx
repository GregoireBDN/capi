import { centsToInput, parseAmountToCents } from '@capi/shared/amounts'
import { currentDay } from '@capi/shared/calendar'
import { beforeTax } from '@capi/shared/dividend-found'
import { dividendErrors, shortName } from '@capi/shared/positions'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { X } from 'lucide-react-native'
import { useState } from 'react'
import { MoneyForm } from '#/amount/MoneyForm'
import type { DividendProposalDto } from '#/api/types.gen'
import { LoadError } from '#/ui/LoadError'
import {
  foundDividendsQuery,
  refuseDividend,
  saveDividend,
  takeRefusalBack,
} from './queries'
import { titleBadge } from './TitleBadge'
import { useSave } from './use-save'

/**
 * A dividend found (#1658) opened by « Reçu » in « À faire »: the same panel
 * as one typed by hand, already filled in, its amount before tax to correct.
 */
export function FoundDividend({
  accountId,
  announcedId,
}: {
  accountId: string
  announcedId: string
}) {
  const list = useQuery(foundDividendsQuery)
  const found = list.data?.find(
    (one) => one.accountId === accountId && one.announcedId === announcedId,
  )
  // Kept while the panel closes: once answered it leaves the list.
  const [kept, setKept] = useState(found)
  if (found && !kept) setKept(found)
  if (kept) return <FoundForm found={kept} />
  return list.isError ? (
    <LoadError
      error={list.error}
      busy={list.isFetching}
      onRetry={() => void list.refetch()}
    />
  ) : null
}

function FoundForm({ found }: { found: DividendProposalDto }) {
  const today = currentDay()
  const name = shortName(found.securityName)
  const [paidOn, setPaidOn] = useState(found.paidOn)
  const [amount, setAmount] = useState(
    found.amountCents === null ? '' : centsToInput(found.amountCents),
  )
  const { busy, refusal, run } = useSave(() => router.back())
  const errors = dividendErrors({ paidOn, amount }, today)
  const cents = parseAmountToCents(amount)
  const save = () => {
    if (cents === null) return
    void run(
      () =>
        saveDividend(found.accountId, undefined, {
          paidOn,
          amountCents: cents,
          announcedId: found.announcedId,
        }),
      'Dividende ajouté',
    )
  }
  const refuse = () =>
    void run(
      () => refuseDividend(found),
      `Pas reçu · ${name}`,
      () => takeRefusalBack(found),
    )
  return (
    <MoneyForm
      badge={titleBadge({ isin: found.isin, name: found.securityName })}
      name={name}
      gesture="Dividende reçu"
      facts={[beforeTax(found)]}
      amount={{
        label: 'Montant net',
        value: amount,
        onChange: setAmount,
        // Another currency: nothing is filled in.
        autoFocus: found.amountCents === null,
        error: amount.trim() === '' ? undefined : errors.amount,
      }}
      day={{ label: 'Reçu le', value: paidOn, onChange: setPaidOn, today }}
      refusal={refusal}
      save={{
        busy,
        disabled: Object.keys(errors).length > 0,
        onSave: save,
        beside: { icon: X, label: 'Pas reçu', onPress: refuse },
      }}
    />
  )
}
