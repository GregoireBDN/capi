import {
  accountsDue,
  OVERDRAWN,
  TITLES_DUE,
  titlesDue,
  TODAY_BALANCE,
  typedBalances,
} from '@capi/shared/account-values'
import type { AmountsAsked } from '@capi/shared/account-values'
import { currentDay } from '@capi/shared/calendar'
import { lastBalanceFacts, lastValueFacts } from '@capi/shared/panel-facts'
import { plural } from '@capi/shared/plural'
import { pricedByHand, PRICES } from '@capi/shared/title-prices'
import { itemNow } from '@capi/shared/todo-run'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import { saveSnapshot } from '#/accounts/queries'
import { MoneyFigure } from '#/amount/MoneyFigure'
import type { TypedAmount } from '#/amount/MoneyFigure'
import type { DashboardAccountDto } from '#/api/types.gen'
import { positionsQuery } from '#/investments/queries'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { overviewQuery, refreshAll } from '#/lib/queries'
import { TaskCard, TaskKey, TaskKeys, TaskWaiting } from '../TaskCard'
import { useTaskPlace } from '../task-place'
import { useInSight } from '../use-in-sight'
import { useRun } from '../use-run'
import { LinkTask, OpenKey } from './LinkTask'

/**
 * « Mes soldes » (#775) or « Mes placements »: the accounts whose balance or
 * value is older than a month, typed on the spot, one at a time.
 */
export function AmountsTask({ what }: { what: AmountsAsked }) {
  const { run } = useTaskPlace()
  const overview = useQuery(overviewQuery)
  const all = overview.data?.accounts ?? []
  const accounts = accountsDue(what, all)
  const account = itemNow(run, accounts)
  if (account)
    return <OneAccount key={account.id} {...{ what, account, accounts }} />
  if (overview.isFetching) return <TaskWaiting />
  const titles = what === 'valeur' ? titlesDue(all) : []
  if (titles.length > 0)
    return <TitlesTask account={titles[0]} count={titles.length} />
  return <LinkTask label="Ouvrir" to="/accounts" />
}

/**
 * A PEA or a compte-titres (#1955): its titles' prices, typed in one panel
 * (#1990); its page when they all come by themselves.
 */
function TitlesTask({
  account,
  count,
}: {
  account: DashboardAccountDto
  count: number
}) {
  const last = { valueCents: account.balanceCents }
  const positions = useQuery(positionsQuery(account.id))
  const byHand = pricedByHand(positions.data?.lines ?? []).length > 0
  return (
    <TaskCard
      icon={ACCOUNT_ICONS[account.type].icon}
      name={account.name}
      sub={TITLES_DUE.sub}
      count={count}
      facts={lastValueFacts(
        { ...last, valueDate: account.balanceDate },
        currentDay(),
      )}
    >
      <OpenKey
        label={byHand ? PRICES.open : TITLES_DUE.open}
        to={byHand ? `/prix?account=${account.id}` : `/accounts/${account.id}`}
      />
    </TaskCard>
  )
}

/** What is typed, « -12,50 » with its sign, as the big figure takes it. */
function useTyped(signed: boolean) {
  const [text, setText] = useState('')
  const out = text.startsWith('-')
  const amount = out ? text.slice(1) : text
  const set = (next: string, negative: boolean) =>
    setText(negative ? `-${next}` : next)
  const field: Pick<TypedAmount, 'value' | 'onChange' | 'sign' | 'onTurn'> = {
    value: amount,
    onChange: (next) => set(next, out),
    ...(signed
      ? {
          sign: out ? 'out' : 'in',
          onTurn: (sign) => set(amount, sign === 'out'),
        }
      : {}),
  }
  return { text, out, field }
}

function OneAccount({
  what,
  account,
  accounts,
}: {
  what: AmountsAsked
  account: DashboardAccountDto
  accounts: readonly DashboardAccountDto[]
}) {
  const today = currentDay()
  const isBalance = what === 'solde'
  const { scrollTo } = useTaskPlace()
  const keys = useInSight(scrollTo)
  const { text, out, field } = useTyped(isBalance)
  const { busy, run } = useRun()
  const entry = typedBalances([account], { [account.id]: text }).at(0)
  const cents = entry?.cents ?? null
  const save = () => {
    if (cents === null) return
    void run('save', async () => {
      await saveSnapshot(account.id, today, {
        valueCents: cents,
        contributionsCents: null,
        note: null,
      })
      void refreshAll()
      return { text: `${plural(1, what)} à jour` }
    })
  }
  const last = { valueCents: account.balanceCents }
  return (
    <TaskCard
      icon={ACCOUNT_ICONS[account.type].icon}
      name={account.name}
      sub={subOf(isBalance, out)}
      count={accounts.length}
      items={accounts}
      figure={
        <MoneyFigure
          {...field}
          label={`${isBalance ? 'Solde' : 'Valeur'} de ${account.name} aujourd’hui`}
          error={entry !== undefined && cents === null}
        />
      }
      facts={
        isBalance
          ? lastBalanceFacts(account, today)
          : lastValueFacts({ ...last, valueDate: account.balanceDate }, today)
      }
    >
      <View ref={keys} collapsable={false} style={{ alignSelf: 'stretch' }}>
        <TaskKeys>
          <TaskKey
            label="Enregistrer"
            busy={busy !== null}
            disabled={cents === null}
            onPress={save}
          />
        </TaskKeys>
      </View>
    </TaskCard>
  )
}

function subOf(isBalance: boolean, out: boolean) {
  if (!isBalance) return 'Valeur d’aujourd’hui'
  return out ? OVERDRAWN : TODAY_BALANCE
}
