import { accountFreshness } from '@capi/shared/crypto-portfolio'
import { formatCents } from '@capi/shared/money'
import {
  Building2,
  ChevronRight,
  FileUp,
  Pencil,
  PencilLine,
  RefreshCw,
  Wallet,
} from 'lucide-react-native'
import { View } from 'react-native'
import type { PortfolioAccountDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'

const SOURCE_ICONS = {
  exchange: Building2,
  wallet: Wallet,
  manual: PencilLine,
}

/** What happened on the day a row gives (the owner, 20 Nov). */
const EVENT_ICONS = { export: FileUp, read: RefreshCw, edit: Pencil }

/** One account: its name over how fresh it is, its value over what to do. */
function AccountLine({
  account,
  now,
  onPress,
}: {
  account: PortfolioAccountDto
  now: Date
  onPress: () => void
}) {
  const theme = useTheme()
  const freshness = accountFreshness(account, now)
  const Event = EVENT_ICONS[freshness.event]
  const value =
    account.holdingCount === 0 ? '—' : formatCents(account.valueCents)
  return (
    <Card style={{ borderRadius: 30 }}>
      <Press
        sink={0.98}
        accessibilityLabel={[
          account.name,
          freshness.text,
          value,
          freshness.warning,
        ]
          .filter(Boolean)
          .join(', ')}
        onPress={onPress}
        style={{
          minHeight: 64,
          gap: 13,
          paddingVertical: 10,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Disc
          icon={SOURCE_ICONS[account.source ?? 'manual']}
          color={theme.chart4}
        />
        <View style={{ flex: 1 }}>
          <T weight={500} numberOfLines={1}>
            {account.name}
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Event size={14} color={theme.muted} />
            <T
              size={16.5}
              color={theme.muted}
              numberOfLines={1}
              style={{ flex: 1 }}
            >
              {freshness.short}
            </T>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
          <T
            weight={600}
            tabular
            color={account.holdingCount === 0 ? theme.muted : undefined}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {value}
          </T>
          {freshness.warning && (
            <T size={15} color={theme.amber} numberOfLines={1}>
              {freshness.warning}
            </T>
          )}
        </View>
        <ChevronRight size={20} color={theme.muted} />
      </Press>
    </Card>
  )
}

/**
 * « Où sont mes cryptos » (#295): the exchanges, wallets and manual
 * accounts, how fresh each is, each opening its page.
 */
export function Accounts({
  accounts,
  now,
  onOpen,
}: {
  accounts: readonly PortfolioAccountDto[]
  now: Date
  onOpen: (accountId: string) => void
}) {
  return (
    <View style={{ gap: 8 }}>
      <SectionTitle>Où sont mes cryptos</SectionTitle>
      {accounts.map((account) => (
        <AccountLine
          key={account.accountId}
          account={account}
          now={now}
          onPress={() => onOpen(account.accountId)}
        />
      ))}
    </View>
  )
}
