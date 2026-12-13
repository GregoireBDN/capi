import { useInShell } from '#/components/app-shell'
import { Button, Card, CardContent } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import {
  Building2Icon,
  ChevronRightIcon,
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

function AccountRow({
  account,
  now,
}: {
  account: PortfolioAccountDto
  now: Date
}) {
  const freshness = accountFreshness(account, now)
  return (
    <li>
      <Link
        to={ROUTES.account}
        params={{ accountId: account.accountId }}
        search={accountLinkSearch('crypto')}
        className="hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring flex min-h-11 items-center gap-2 @min-[400px]:gap-3 rounded-lg px-2 py-2 text-sm transition-colors outline-none focus-visible:ring-2"
      >
        <span
          aria-hidden
          // 32px whatever the root size; left out on the narrowest cards.
          className="bg-muted text-muted-foreground hidden size-[32px] shrink-0 items-center justify-center rounded-full @[12rem]:flex [&_svg]:size-[16px]"
        >
          {SOURCE_ICONS[account.source ?? 'manual']}
        </span>
        {/* The name and how it is fed on the left, the value (and what is
            wrong) on the right, centred beside the chevron. */}
        <span className="block min-w-0 flex-1 space-y-0.5">
          <span className="block truncate font-medium">{account.name}</span>
          {/* What happened as a small icon (owner, 20 Nov), then the full
              sentence when the row has room, only when on a phone. */}
          <span className="text-muted-foreground flex items-start gap-1 text-xs break-normal">
            <span
              aria-hidden
              className="flex h-[1.4em] shrink-0 items-center [&_svg]:size-[0.85em]"
            >
              {EVENT_ICONS[freshness.event]}
            </span>
            <span className="hidden @min-[400px]:inline">{freshness.text}</span>
            <span className="@min-[400px]:hidden">
              <span aria-hidden>{freshness.short}</span>
              <span className="sr-only">{freshness.text}</span>
            </span>
          </span>
        </span>
        <span className="shrink-0 space-y-0.5 text-right">
          <span className="block font-medium whitespace-nowrap tabular-nums">
            {account.holdingCount === 0 ? (
              <span className="text-muted-foreground">—</span>
            ) : (
              formatCents(account.valueCents)
            )}
          </span>
          {freshness.warning && (
            <span className="text-warning-foreground dark:text-warning block text-xs whitespace-nowrap">
              {freshness.warning}
            </span>
          )}
        </span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </Link>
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
            <AccountRow key={account.accountId} account={account} now={now} />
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
