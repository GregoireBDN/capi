import { useInShell } from '#/components/app-shell'
import { Button, Card, CardContent, IconDisc, ItemRow } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import {
  Building2Icon,
  FileUpIcon,
  PencilIcon,
  PencilLineIcon,
  PlusIcon,
  RefreshCwIcon,
  WalletIcon,
} from 'lucide-react'
import type { CryptoPortfolioDto, PortfolioAccountDto } from '#/api/types.gen'
import { DashboardCardHeader } from '#/components/shared'
import { accountLinkSearch } from '#/components/account-core'
import { formatCents } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { accountFreshness } from './portfolio-view'

const SOURCE_ICONS = {
  exchange: <Building2Icon />,
  wallet: <WalletIcon />,
  manual: <PencilLineIcon />,
}

/** What happened on the day a narrow account row gives (owner, 20 Nov). */
const EVENT_ICONS = {
  export: <FileUpIcon />,
  read: <RefreshCwIcon />,
  edit: <PencilIcon />,
}

/** « +178,40 € », toned. */

function AccountLine({
  account,
  now,
}: {
  account: PortfolioAccountDto
  now: Date
}) {
  const freshness = accountFreshness(account, now)
  return (
    <li>
      <ItemRow
        asChild
        className="gap-2 @min-[400px]:gap-3"
        leading={
          // Left out on the narrowest cards.
          <IconDisc className="hidden @[12rem]:grid">
            {SOURCE_ICONS[account.source ?? 'manual']}
          </IconDisc>
        }
        title={account.name}
        // What happened as a small icon (owner, 20 Nov), then the full
        // sentence when the row has room, only when on a phone.
        subtitle={
          <>
            {EVENT_ICONS[freshness.event]}
            <span className="hidden @min-[400px]:inline">{freshness.text}</span>
            <span className="@min-[400px]:hidden">
              <span aria-hidden>{freshness.short}</span>
              <span className="sr-only">{freshness.text}</span>
            </span>
          </>
        }
        amount={
          account.holdingCount === 0 ? (
            <span className="text-muted-foreground">—</span>
          ) : (
            formatCents(account.valueCents)
          )
        }
        amountNote={
          freshness.warning && (
            <span className="text-warning-foreground dark:text-warning">
              {freshness.warning}
            </span>
          )
        }
      >
        <Link
          to={ROUTES.account}
          params={{ accountId: account.accountId }}
          search={accountLinkSearch('crypto')}
        />
      </ItemRow>
    </li>
  )
}

/**
 * « Où sont mes cryptos » (#295): the exchanges, wallets and manual accounts
 * as compact rows, how fresh each is, each opening its page.
 */
export function AccountsCard({
  data,
  now,
  onAdd,
}: {
  data: CryptoPortfolioDto
  now: Date
  onAdd: () => void
}) {
  const inShell = useInShell()
  return (
    <Card role="region" aria-label="Où sont mes cryptos" className="min-w-0">
      <DashboardCardHeader title="Où sont mes cryptos" />
      <CardContent className="@container space-y-3">
        <ul aria-label="Comptes crypto" className="space-y-0.5">
          {data.accounts.map((account) => (
            <AccountLine key={account.accountId} account={account} now={now} />
          ))}
        </ul>
        {/* Inside the shell, « Ajouter des cryptos » of the page's « ⋮ »
            does it (#386). */}
        {!inShell && (
          <Button
            className="w-full"
            variant="secondary"
            outline
            iconStart={<PlusIcon />}
            onClick={onAdd}
          >
            Ajouter une plateforme ou un wallet
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

/**
 * Crypto (#295): the portfolio. What every crypto is worth together and how
 * it moved, the split by asset, one row per asset summed over every
 * exchange, wallet and manual account, then « Où sont mes cryptos ». One
 * « Actualiser » (the wallets' chains where the server reads them, then the
 * prices) and one « Ajouter » flow for every source.
 */
