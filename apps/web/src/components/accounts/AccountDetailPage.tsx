import { Button } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { CoinsIcon, FileUpIcon } from 'lucide-react'
import { useState } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import { PageBack } from '#/components/app-shell'
import type { PageAction } from '#/components/app-shell'
import {
  ExchangeImportSheet,
  HoldingsPanel,
  PendingCard,
  CryptoHistory,
  useWalletRefresh,
  WalletAccount,
} from '#/components/crypto'
import { AddOperationSheet } from '#/components/expenses'
import { ROUTES } from '#/lib/routes'
import {
  accountBackLink,
  historyPoints,
  accountQuery,
  performanceQuery,
  AccountDetails,
} from '#/components/account-core'
import type { AccountSearch } from '#/components/account-core'
import { BalanceOnlyAccount } from './BalanceOnlyAccount'
import { CashAccount } from './CashAccount'
import { currentDay } from '@capi/shared/calendar'
import { InvestedSheet } from './InvestedSheet'
import { isInvestmentType } from '@capi/shared/accounts'
import { GiftCardAccount } from './GiftCardAccount'
import { MealVoucherAccount } from './MealVoucherAccount'
import { SnapshotEditor } from './SnapshotEditor'
import {
  DividendSheet,
  LinesCard,
  PositionSheets,
  usePositions,
  useStatementNotes,
} from '#/components/positions'
import { LoadError } from '#/components/errors'
import { InvestmentTop } from './InvestmentTop'
import { mainAction } from './main-action'
import { ValueChart } from './ValueChart'
import { accountValueHistory } from './account-value-history'
import { PageSkeleton } from './PageSkeleton'
import {
  AccountHeader,
  CryptoDetails,
  InvestmentDetails,
  NoValueYet,
  StaleValueAlert,
} from './AccountDetailParts'

/**
 * One account, under one header (name, institution, archived badge): what
 * updates its figure is the round key of its title (`mainAction`), what is
 * done now and then at the page's end (#1541). Investment accounts: their value
 * and performance from their dated snapshots (statement values) and the
 * history chart; crypto accounts also list their holdings, valued every day
 * at the last known prices. Checking and savings accounts: their balance and
 * its freshness, its evolution, their latest transactions, imports and
 * recurring debits (`CashAccount`, #293). The typed values themselves (an
 * investment's statement values, a bank account's statement balances, a
 * meal-voucher card's corrections) are in « Historique des valeurs », a
 * screen of its own opened from the page's actions (#420).
 */
export function AccountDetailPage({
  accountId,
  origin = {},
}: {
  accountId: string
  /** Where it was opened from (`?from=`, `?month=`), for its back link. */
  origin?: AccountSearch
}) {
  const back = accountBackLink(origin)
  const account = useQuery(accountQuery(accountId))
  const performance = useQuery(performanceQuery(accountId))
  const [addingValue, setAddingValue] = useState(false)
  // An exchange's export, from the page's round key (#447).
  const [exportOpen, setExportOpen] = useState(false)
  // The wallet's Ledger Live sheet is mounted once first opened (#426): its
  // page stays as light as before for the many visits that never import.
  const [exportMounted, setExportMounted] = useState(false)
  const [adding, setAdding] = useState(false)
  const [investedOpen, setInvestedOpen] = useState(false)
  // The lines of a PEA or a compte-titres (#413, #414): the line, price and
  // cash editors.
  const [lineEditor, setLineEditor] = useState<{
    open: boolean
    line?: PositionLineDto
  }>({ open: false })
  const [priceLine, setPriceLine] = useState<PositionLineDto | null>(null)
  const [cashOpen, setCashOpen] = useState(false)
  // A compte-titres' dividends (#414).
  const [addingDividend, setAddingDividend] = useState(false)
  const pea = account.data?.type === 'brokerage'
  const securities = account.data?.type === 'securities'
  const withPositions = pea || securities
  const positions = usePositions(accountId, withPositions)
  const statements = useStatementNotes(positions.data?.statements)
  const navigate = useNavigate()
  const today = currentDay()
  const walletRefresh = useWalletRefresh(accountId)

  if (account.isPending || performance.isPending) {
    return (
      <div>
        <PageBack back={back} className="mb-3" />
        <PageSkeleton />
      </div>
    )
  }

  const error = account.error ?? performance.error
  if (error || !account.data || !performance.data) {
    return (
      <div>
        <PageBack back={back} className="mb-3" />
        <LoadError
          error={error}
          onRetry={() =>
            Promise.all([account.refetch(), performance.refetch()])
          }
          goneTitle="Compte introuvable"
          fallback={
            <Button asChild size="lg">
              <Link to={ROUTES.accounts}>Mes comptes</Link>
            </Button>
          }
        />
      </div>
    )
  }

  const data = performance.data
  const current = account.data
  const investment = isInvestmentType(current.type)
  // Crypto accounts are valued from their holdings (one snapshot per day).
  const crypto = current.type === 'crypto'
  const writable = current.archivedAt === null
  // A wallet: one value, one refresh, its keys and tokens (#269).
  const wallet = crypto && current.cryptoSource === 'wallet'
  // A meal-voucher card: entered by hand, its entries first (#298).
  const mealVoucher = current.type === 'meal_voucher'
  // « Solde seul » (#775): followed by its typed balances, no import.
  const balanceOnly = current.balanceOnly
  const openAdd = () => setAddingValue(true)
  const snapshotEditor = {
    account: current,
    today,
    withContributions: investment,
    balance: balanceOnly,
    // A new value carries the invested amount only while it is typed on the
    // values: a base counts from its own day (#360).
    defaultContributionsCents:
      data.investedBase || data.contributionsSource === 'links'
        ? null
        : data.contributionsCents,
  }
  // The chart's contributions: from the linked transfers when they make them.
  const chartSnapshots = data.snapshots.map((snapshot, i) => ({
    ...snapshot,
    contributionsCents:
      data.contributionsHistory[i]?.contributionsCents ??
      snapshot.contributionsCents,
  }))
  const openImport = () =>
    void navigate({ to: ROUTES.import, search: { account: current.id } })
  // Its typed values, a row of « Plus d’informations » (#420, #447).
  const valueHistory = accountValueHistory(
    current,
    data,
    writable
      ? {
          editor: (toList, snapshot) => (
            <SnapshotEditor
              {...snapshotEditor}
              open
              onOpenChange={(open) => !open && toList()}
              snapshot={snapshot}
              statement={snapshot && statements?.has(snapshot.date)}
            />
          ),
          statements,
        }
      : {},
  )
  const valued = data.valueCents !== null
  const main = mainAction({
    account: current,
    valued,
    refresh: walletRefresh,
    onExport: () => setExportOpen(true),
    onValue: openAdd,
    onPayment: () => setAdding(true),
    onImport: openImport,
  })
  const endActions: PageAction[] =
    writable && securities
      ? [
          {
            label: 'Ajouter un dividende',
            icon: <CoinsIcon />,
            onSelect: () => setAddingDividend(true),
          },
        ]
      : []

  // A gift card (#941): what is left, its bar and last day, its purchases.
  if (current.type === 'gift_card') {
    return (
      <div className="@container space-y-6">
        <AccountHeader account={current} back={back} />
        <GiftCardAccount account={current} writable={writable} today={today} />
      </div>
    )
  }

  // A wallet (#294): its value, holdings by asset, evolution, then its keys
  // and tokens; its values come from the chain, so none is added by hand.
  if (wallet) {
    return (
      <div className="@container space-y-6">
        <AccountHeader
          account={current}
          back={back}
          main={main}
          // Its own history (#426): the cost of what it received.
          actions={
            writable
              ? [
                  {
                    label: 'Importer l’historique Ledger Live',
                    icon: <FileUpIcon />,
                    onSelect: () => {
                      setExportMounted(true)
                      setExportOpen(true)
                    },
                  },
                ]
              : []
          }
        />
        <WalletAccount
          account={current}
          performance={data}
          writable={writable}
          today={today}
          refreshing={walletRefresh.isPending}
          onTokensChanged={walletRefresh.refresh}
        />
        {writable && exportMounted && (
          <ExchangeImportSheet
            open={exportOpen}
            onOpenChange={setExportOpen}
            accountId={current.id}
            source="wallet"
          />
        )}
      </div>
    )
  }

  return (
    <div className="@container space-y-6">
      <AccountHeader
        account={current}
        back={back}
        main={main}
        actions={endActions}
      />

      {investment && <StaleValueAlert performance={data} crypto={crypto} />}

      {/* The same summary on every investment account (#360), then what
          it holds, its evolution and its values. */}
      {investment && valued && (
        <InvestmentTop
          account={current}
          performance={data}
          writable={writable}
          today={today}
          onEditInvested={() => setInvestedOpen(true)}
        />
      )}

      {/* The lines of a PEA (#413, the owner's « A. Comme le Crypto ») or a
          compte-titres (#414), alike. */}
      {withPositions && (
        <LinesCard
          accountId={current.id}
          accountType={pea ? 'brokerage' : 'securities'}
          writable={writable}
          onAddLine={() => setLineEditor({ open: true })}
          onEditLine={(line) => setLineEditor({ open: true, line })}
          onEditPrice={setPriceLine}
          onEditCash={() => setCashOpen(true)}
        />
      )}

      {/* Coins from or to somewhere the app can't see (#373). */}
      {crypto && <PendingCard accountId={current.id} writable={writable} />}

      {crypto && (
        <HoldingsPanel
          accountId={current.id}
          writable={writable}
          source={current.cryptoSource ?? 'manual'}
        />
      )}

      {mealVoucher ? (
        <>
          <MealVoucherAccount
            account={current}
            writable={writable}
            paying={adding}
            onPayingChange={setAdding}
            onCorrectBalance={openAdd}
          />
          <AccountDetails items={[valueHistory]} />
        </>
      ) : investment ? (
        !valued &&
        !crypto && <NoValueYet onAdd={writable ? openAdd : undefined} />
      ) : balanceOnly ? (
        <BalanceOnlyAccount
          account={current}
          snapshots={data.snapshots}
          writable={writable}
          today={today}
          onUpdate={openAdd}
          details={[valueHistory]}
        />
      ) : (
        <CashAccount
          account={current}
          writable={writable}
          today={today}
          onImport={openImport}
          onAddTransaction={() => setAdding(true)}
          details={[valueHistory]}
        />
      )}

      {/* A crypto account's values: one per day and today's, read only. */}
      {crypto && historyPoints(data).length > 0 && (
        <CryptoHistory performance={data} today={today} label="Valeur" />
      )}

      {investment && !crypto && data.snapshots.length > 0 && (
        <ValueChart
          snapshots={chartSnapshots}
          withContributions
          onAdd={writable ? openAdd : undefined}
        />
      )}

      {/* Read now and then, one tap away (#447). */}
      {investment && !crypto && (
        <InvestmentDetails
          account={current}
          performance={data}
          writable={writable}
          valueHistory={valueHistory}
        />
      )}
      {crypto && (
        <CryptoDetails
          account={current}
          writable={writable}
          exportOpen={exportOpen}
          onExportOpen={setExportOpen}
        />
      )}

      {writable && (
        <>
          {/* A crypto account's values are never typed (#366). */}
          {!crypto && (
            <SnapshotEditor
              {...snapshotEditor}
              open={addingValue}
              onOpenChange={setAddingValue}
            />
          )}
          {securities && (
            <DividendSheet
              open={addingDividend}
              onOpenChange={setAddingDividend}
              account={current}
              today={today}
            />
          )}
          {withPositions && (
            <PositionSheets
              account={current}
              positions={positions.data}
              today={today}
              lineEditor={lineEditor}
              onLineClose={() => setLineEditor({ open: false })}
              priceLine={priceLine}
              onPriceClose={() => setPriceLine(null)}
              cashOpen={cashOpen}
              onCashOpenChange={setCashOpen}
            />
          )}
          {/* A crypto account's cost follows its coins (#373). */}
          {investment && !crypto && (
            <InvestedSheet
              open={investedOpen}
              onOpenChange={setInvestedOpen}
              account={current}
              performance={data}
            />
          )}
          {!investment && !mealVoucher && (
            <AddOperationSheet
              open={adding}
              onOpenChange={setAdding}
              initialAccountId={current.id}
            />
          )}
        </>
      )}
    </div>
  )
}
