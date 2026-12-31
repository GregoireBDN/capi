import { useQuery } from '@tanstack/react-query'
import { FolderLock } from 'lucide-react-native'
import { View } from 'react-native'
import { vaultQuery } from '#/documents/queries'
import { VaultClosed, VaultOpen } from '#/documents/Vault'
import { useTheme } from '#/lib/theme'
import { Gated } from '#/nav/Gated'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { LoadError } from '#/ui/LoadError'
import { radii } from '#/lib/tokens'

/**
 * « Documents » (#789): the vault of PDFs kept, encrypted with the user's
 * own key. Closed, a folder and its key (a fresh sign-in, then 5 minutes
 * for this session); open, the year and its documents by kind.
 */
function Documents() {
  const theme = useTheme()
  const vault = useQuery(vaultQuery)
  if (vault.isError && !vault.data)
    return (
      <LoadError
        error={vault.error}
        busy={vault.isFetching}
        onRetry={() => void vault.refetch()}
      />
    )
  return (
    <Screen fill={vault.data?.open === false}>
      <PageHeader
        title="Documents"
        icon={FolderLock}
        back={{ label: 'Menu', href: '/menu' }}
      />
      {!vault.data ? (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 320,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      ) : vault.data.open ? (
        <VaultOpen status={vault.data} />
      ) : (
        <VaultClosed status={vault.data} />
      )}
    </Screen>
  )
}

export default function DocumentsPage() {
  return (
    <Gated path="/documents">
      <Documents />
    </Gated>
  )
}
