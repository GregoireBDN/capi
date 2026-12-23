import { TabBar, TabBarAction, TabBarLink } from '@capi/ui'
import { useDiscreet } from '@capi/ui/lib/discreet'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowRightLeftIcon, HouseIcon, PlusIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  ChooseKindProvider,
  ManualTransactionSheet,
} from '#/components/expenses'
import type { KeptFigures } from '#/lib/offline/figures'
import { onQueueChanged } from '#/lib/offline/queue'
import { ROUTES } from '#/lib/routes'
import { OfflineHeader } from './OfflineHeader'
import { OfflineHome } from './OfflineHome'
import { OfflineOperations } from './OfflineOperations'
import { useServerBack } from './use-server-back'

type Place = 'home' | 'operations'

const openCapi = () => window.location.reload()

/** Back in reach of the server: Capi opens, never over an open sheet. */
function openUnlessBusy() {
  if (!document.querySelector('[role="dialog"], [role="alertdialog"]')) {
    openCapi()
  }
}

/** « En attente » is read again when an entry changes. */
function useFreshQueue() {
  const queryClient = useQueryClient()
  useEffect(
    () =>
      onQueueChanged(() => {
        void queryClient.invalidateQueries({ queryKey: ['offline'] })
      }),
    [queryClient],
  )
}

/**
 * Capi opened without a connection (#1295, the owner's « Trois boutons,
 * l'essentiel »): the figures kept on the phone, read only, and adding.
 * Every button leads somewhere that works. Back in reach of the server,
 * Capi opens by itself.
 */
export function OfflinePage({
  userId,
  figures,
}: {
  userId: string
  figures: KeptFigures | undefined
}) {
  useFreshQueue()
  const back = useServerBack(openUnlessBusy)
  const discreet = useDiscreet()
  const [place, setPlace] = useState<Place>(() =>
    window.location.pathname.startsWith(ROUTES.transactions)
      ? 'operations'
      : 'home',
  )
  const [adding, setAdding] = useState<{ open: boolean; categoryId?: string }>({
    open: false,
  })
  const add = (categoryId?: string) => setAdding({ open: true, categoryId })

  return (
    <div data-app-shell className="relative flex min-h-0 flex-1 flex-col">
      <OfflineHeader
        hasFigures={figures !== undefined}
        back={back}
        onOpen={openCapi}
      />
      {/* Redrawn whole when « Mode discret » changes, as in the app. */}
      <main
        key={`${place} ${discreet ? 'discreet' : 'clear'}`}
        className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain"
      >
        <div className="@container mx-auto flex min-h-full w-full max-w-xl flex-col px-4 pt-2.5 pb-[calc(6rem+env(safe-area-inset-bottom))]">
          {place === 'home' ? (
            <OfflineHome
              userId={userId}
              figures={figures}
              onAdd={add}
              onRetry={openCapi}
            />
          ) : (
            <OfflineOperations userId={userId} figures={figures} />
          )}
        </div>
      </main>
      <TabBar aria-label="Navigation" places={3}>
        <TabBarLink
          asChild
          icon={<HouseIcon aria-hidden />}
          label="Accueil"
          active={place === 'home'}
        >
          <button type="button" onClick={() => setPlace('home')} />
        </TabBarLink>
        <TabBarAction
          icon={<PlusIcon aria-hidden />}
          label="Ajouter"
          aria-expanded={adding.open}
          onClick={() => add()}
        />
        <TabBarLink
          asChild
          icon={<ArrowRightLeftIcon aria-hidden />}
          label="Opérations"
          active={place === 'operations'}
        >
          <button type="button" onClick={() => setPlace('operations')} />
        </TabBarLink>
      </TabBar>
      <ChooseKindProvider value>
        <ManualTransactionSheet
          open={adding.open}
          onOpenChange={(open) => setAdding((state) => ({ ...state, open }))}
          initialCategoryId={adding.categoryId}
        />
      </ChooseKindProvider>
    </div>
  )
}
