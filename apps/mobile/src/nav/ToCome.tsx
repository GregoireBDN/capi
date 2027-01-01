import { ExternalLink, House, ToggleLeft } from 'lucide-react-native'
import { router } from 'expo-router'
import { MODULES } from '@capi/shared/modules'
import { haptic } from '#/lib/haptics'
import { moduleOff, pageOf, PAGES } from '#/lib/pages'
import { useModuleClosed, useModules } from '#/lib/queries'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { ErrorScreen } from '#/ui/ErrorScreen'
import { openWeb } from './open-web'
import { PAGE_ICONS } from './page-icons'
import { PageHeader } from './PageHeader'
import { Screen } from './Screen'

/**
 * A page the app does not have yet: it says so and opens the web app's. The
 * page of a switched-off module leads to its switch instead, and an address
 * that is no page of Capi, or is closed to this account, says that.
 */
export function ToCome({
  path,
  search = '',
  tab = false,
}: {
  /** « /owed/12 » */
  path: string
  /** « ?month=2026-10 » */
  search?: string
  /** It has its own place in the tab bar: no way back. */
  tab?: boolean
}) {
  const off = moduleOff(path, useModules())
  const isClosed = useModuleClosed()
  const page = pageOf(path)
  if (!page || (off && isClosed(off)))
    return (
      <ErrorScreen kind="page">
        <Button
          icon={House}
          label="Accueil"
          onPress={() => router.replace('/')}
        />
      </ErrorScreen>
    )
  return (
    <Screen>
      <PageHeader
        title={PAGES[page]}
        icon={PAGE_ICONS[page]}
        back={tab ? undefined : { label: 'Menu', href: '/menu' }}
      />
      {off ? (
        <EmptyState
          icon={ToggleLeft}
          title="Module coupé"
          note={MODULES[off].label}
        >
          <Button
            icon={ToggleLeft}
            label="Rallumer"
            onPress={() => {
              haptic.open()
              router.push({
                pathname: '/settings/modules',
                params: { module: off },
              })
            }}
          />
        </EmptyState>
      ) : (
        <EmptyState icon={PAGE_ICONS[page]} title="Bientôt dans l’app">
          <Button
            icon={ExternalLink}
            label="Ouvrir sur le web"
            onPress={() => openWeb(`${path}${search}`)}
          />
        </EmptyState>
      )}
    </Screen>
  )
}
