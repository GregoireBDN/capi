import { findBanks } from '@capi/shared/bank-connection'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { BankTile } from './BankTile'
import { goToBank } from './consent'
import { bankError, banksQuery, startConsent } from './queries'

/**
 * The banks to connect, searched: one tap goes to the bank's page. In the
 * bank's panel, and on the welcome's own screen (`onLinked`: the bank
 * connected is handed over instead of its panel opening).
 */
export function BankChoices({
  accounts,
  onLeave,
  onLinked,
}: {
  accounts: readonly AccountDto[]
  /** Just before leaving for the bank's page. */
  onLeave?: () => void
  onLinked?: (connectionId: string) => void
}) {
  const theme = useTheme()
  const banks = useQuery(banksQuery)
  const [query, setQuery] = useState('')
  const [going, setGoing] = useState<string | null>(null)
  const found = findBanks(banks.data ?? [], accounts, query)
  return (
    <>
      {/* Straight on the welcome's blue, the field is a white one. */}
      <View
        style={
          onLinked && {
            backgroundColor: theme.card,
            borderRadius: radii.control,
          }
        }
      >
        <TextField
          icon={Search}
          label="Rechercher"
          accessibilityLabel="Rechercher une banque"
          autoCorrect={false}
          value={query}
          onChange={setQuery}
        />
      </View>
      {banks.isPending && (
        <View
          accessibilityLabel="Chargement des banques"
          style={{
            height: 260,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
      {banks.isError && (
        <T color={theme.destructive} accessibilityRole="alert">
          {bankError(banks.error)}
        </T>
      )}
      {banks.isSuccess && found.length === 0 && (
        <T color={theme.muted}>Aucune banque.</T>
      )}
      {found.length > 0 && (
        <Card
          style={{ paddingVertical: 4, opacity: going === null ? 1 : 0.6 }}
          pointerEvents={going === null ? 'auto' : 'none'}
        >
          {found.map((bank) => (
            <Row
              key={`${bank.provider}:${bank.name}`}
              leading={<BankTile name={bank.name} />}
              title={bank.name}
              trailing={
                going === bank.name ? (
                  <ActivityIndicator color={theme.muted} />
                ) : undefined
              }
              onPress={() => {
                haptic.choice()
                setGoing(bank.name)
                onLeave?.()
                void goToBank(() => startConsent(bank), true, onLinked).finally(
                  () => setGoing(null),
                )
              }}
            />
          ))}
        </Card>
      )}
    </>
  )
}
