import { FieldError } from '@capi/ui'
import {
  accountsDue,
  OVERDRAWN,
  TITLES_DUE,
  titlesDue,
  TODAY_BALANCE,
  typedBalances,
} from '@capi/shared/account-values'
import type { AmountsAsked } from '@capi/shared/account-values'
import { LARGE_AMOUNT_CENTS } from '@capi/shared/amounts'
import { currentDay } from '@capi/shared/calendar'
import { lastBalanceFacts, lastValueFacts } from '@capi/shared/panel-facts'
import { PRICES } from '@capi/shared/title-prices'
import { itemNow } from '@capi/shared/todo-run'
import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import type { DashboardAccountDto } from '#/api/types.gen'
import { useBalancesSave } from '#/components/account-core'
import { BigAmountField, useSignedText } from '#/components/amount'
import { dashboardOverviewQuery } from '#/components/dashboard'
import { PricesSheet, usePricedByHand } from '#/components/positions'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { useTaskPlace } from '../task-place'
import { DeskFrame, TaskCard, TaskKey, TaskWaiting } from '../TaskCard'
import { AccountAmountRow } from './AccountAmountRow'
import { LinkTask, OpenKey } from './LinkTask'

/** The accounts whose balance or value is older than a month. */
export function AmountsTask({ what }: { what: AmountsAsked }) {
  const { look, run } = useTaskPlace()
  const overview = useQuery(dashboardOverviewQuery())
  const all = overview.data?.accounts ?? []
  const accounts = accountsDue(what, all)
  const account = itemNow(run, accounts)
  if (!account) {
    if (overview.isFetching) return <TaskWaiting />
    const titles = what === 'valeur' ? titlesDue(all) : []
    return titles.length > 0 ? (
      <TitlesTask account={titles[0]} count={titles.length} />
    ) : (
      <LinkTask label="Ouvrir" link={{ to: ROUTES.accounts }} />
    )
  }
  return look === 'phone' ? (
    <OneAccount key={account.id} {...{ what, account, accounts }} />
  ) : (
    <EveryAccount {...{ what, accounts }} />
  )
}

/**
 * A PEA or a compte-titres (#1955): its titles' prices, typed here in one
 * panel (#1990); its page when they all come by themselves.
 */
function TitlesTask({
  account,
  count,
}: {
  account: DashboardAccountDto
  count: number
}) {
  const last = { valueCents: account.balanceCents }
  const [typing, setTyping] = useState(false)
  const byHand = usePricedByHand(account.id).length > 0
  return (
    <TaskCard
      icon={ACCOUNT_TYPE_ICONS[account.type].icon}
      name={account.name}
      sub={TITLES_DUE.sub}
      count={count}
      facts={lastValueFacts(
        { ...last, valueDate: account.balanceDate },
        currentDay(),
      )}
    >
      {byHand ? (
        <TaskKey className="w-full" onClick={() => setTyping(true)}>
          {PRICES.open}
        </TaskKey>
      ) : (
        <OpenKey
          label={TITLES_DUE.open}
          link={{ to: ROUTES.account, params: { accountId: account.id } }}
        />
      )}
      <PricesSheet
        accountId={account.id}
        open={typing}
        onOpenChange={setTyping}
      />
    </TaskCard>
  )
}

/** A phone: one account at a time, its amount the big figure. */
function OneAccount({
  what,
  account,
  accounts,
}: {
  what: AmountsAsked
  account: DashboardAccountDto
  accounts: readonly DashboardAccountDto[]
}) {
  const id = useId()
  const today = currentDay()
  const [text, setText] = useState('')
  const signed = useSignedText(text, setText)
  const save = useBalancesSave(() => setText(''), what)
  const entry = typedBalances([account], { [account.id]: text }).at(0)
  const wrong = entry !== undefined && entry.cents === null
  const isBalance = what === 'solde'
  const last = { ...account, valueCents: account.balanceCents }
  return (
    <TaskCard
      icon={ACCOUNT_TYPE_ICONS[account.type].icon}
      name={account.name}
      sub={
        !isBalance
          ? 'Valeur d’aujourd’hui'
          : signed.sign === 'out'
            ? OVERDRAWN
            : TODAY_BALANCE
      }
      count={accounts.length}
      items={accounts}
      figure={
        <form
          id={`${id}-form`}
          className="-my-3 flex w-full"
          onSubmit={(event) => {
            event.preventDefault()
            if (entry && !wrong && !save.isPending) save.mutate([entry])
          }}
        >
          <BigAmountField
            id={`${id}-amount`}
            label={`${isBalance ? 'Solde' : 'Valeur'} de ${account.name} aujourd’hui`}
            maxCents={LARGE_AMOUNT_CENTS}
            error={wrong}
            value={signed.value}
            onValueChange={signed.onValueChange}
            {...(isBalance
              ? { sign: signed.sign, onSignChange: signed.onSignChange }
              : {})}
          />
        </form>
      }
      facts={
        isBalance
          ? lastBalanceFacts(account, today)
          : lastValueFacts({ ...last, valueDate: account.balanceDate }, today)
      }
    >
      {wrong && (
        <FieldError id={`${id}-amount-error`}>
          Montant invalide (ex. 12 345,67)
        </FieldError>
      )}
      <div className="flex w-full">
        <TaskKey
          type="submit"
          form={`${id}-form`}
          disabled={!entry || wrong}
          loading={save.isPending}
        >
          Enregistrer
        </TaskKey>
      </div>
    </TaskCard>
  )
}

/** A computer: a field for each account, saved together. */
function EveryAccount({
  what,
  accounts,
}: {
  what: AmountsAsked
  accounts: readonly DashboardAccountDto[]
}) {
  const [typed, setTyped] = useState<Record<string, string | undefined>>({})
  const save = useBalancesSave(() => setTyped({}), what)
  const entries = typedBalances(accounts, typed)
  const wrong = new Set(
    entries.filter(({ cents }) => cents === null).map((e) => e.account.id),
  )
  return (
    <DeskFrame count={accounts.length}>
      <form
        className="flex flex-1 flex-col gap-[10px]"
        onSubmit={(event) => {
          event.preventDefault()
          if (!save.isPending) save.mutate(entries)
        }}
      >
        {accounts.map((account) => (
          <AccountAmountRow
            key={account.id}
            account={account}
            signed={what === 'solde'}
            text={typed[account.id] ?? ''}
            wrong={wrong.has(account.id)}
            onChange={(text) =>
              setTyped((before) => ({ ...before, [account.id]: text }))
            }
          />
        ))}
        <div className="mt-auto flex pt-[6px]">
          <TaskKey
            type="submit"
            disabled={entries.length === 0 || wrong.size > 0}
            loading={save.isPending}
          >
            Enregistrer
          </TaskKey>
        </div>
      </form>
    </DeskFrame>
  )
}
