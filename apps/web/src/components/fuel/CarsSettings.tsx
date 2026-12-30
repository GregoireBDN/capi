import { Button, ConfirmDialog, IconDisc, Skeleton } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate } from '@tanstack/react-router'
import { ChevronRightIcon, FuelIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from '#/lib/toast'
import type { CarDto, FuelShareDto } from '#/api/types.gen'
import {
  afterFuelChanged,
  ContactAvatar,
  owedErrorMessage,
  removeFuelShare,
  useFuelShares,
} from '#/components/owed'
import { SectionTitle } from '#/components/shared'
import { categoriesQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'
import { cn } from '@capi/ui/lib/utils'
import { CarRows } from './CarRows'
import { CarSheet } from './CarSheet'
import { CategoriesSheet } from './CategoriesSheet'
import { FuelStart } from './FuelStart'
import { HabitsList } from './HabitsList'
import { ShareMode } from './ShareMode'

/** The one fuel share, while it loads, or what went wrong. */
function useShare() {
  const shares = useFuelShares()
  if (shares.isPending) {
    return { wait: <Skeleton className="h-64 w-full rounded-xl" /> }
  }
  if (shares.isError) {
    return {
      wait: (
        <p className="text-destructive text-sm">
          {owedErrorMessage(shares.error)}
        </p>
      ),
    }
  }
  return { share: shares.data.shares.at(0) }
}

/**
 * Réglages › Voitures (#963; the owner's « Une question, puis les
 * voitures », 2026-12-30, #1818: « pas l’impression que ce soit un réglage »):
 * a page of settings, so no month, no pot, no amount. « Comment
 * partager ? » on top, answered on the page; then the cars; then with whom
 * and which categories are fills; « Arrêter le partage » last. A month's
 * fuel is read on the person's page of Dépenses partagées.
 */
export function CarsSettings() {
  const { share, wait } = useShare()
  if (wait) return wait
  if (!share) return <FuelStart />
  // Its own state follows the share: a mode saved elsewhere redraws.
  return <ShareSettings key={share.id} share={share} />
}

/** Réglages › Voitures › Trajets habituels (« Au km », #964). */
export function CarTrips() {
  const { share, wait } = useShare()
  if (wait) return wait
  if (!share) return <Navigate to={ROUTES.settingsCars} replace />
  return <HabitsList share={share} />
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <SectionTitle id={id} title={title} />
      {children}
    </section>
  )
}

const ROW = 'flex min-h-[56px] items-center gap-3 px-2'

function ShareSettings({ share }: { share: FuelShareDto }) {
  const queryClient = useQueryClient()
  const [car, setCar] = useState<CarDto | 'new' | null>(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [stopping, setStopping] = useState(false)
  const name = share.contactName
  const stop = useMutation({
    mutationFn: () => removeFuelShare(share.id),
    onSuccess: () => afterFuelChanged(queryClient),
    onError: (error) => toast.error(owedErrorMessage(error)),
  })

  return (
    <div className="space-y-4">
      <ShareMode share={share} />

      <Group title="Voitures">
        <CarRows share={share} onOpen={setCar} />
      </Group>

      <Group title="Avec">
        <ul className={ROW_LIST}>
          <li>
            <Link
              to={ROUTES.owedContact}
              params={{ contactId: share.contactId }}
              className={cn(ROW_BUTTON, ROW)}
            >
              <ContactAvatar name={name} className="size-[32px] text-[12px]" />
              <span className="min-w-0 flex-1 truncate font-medium">
                {name}
              </span>
              <ChevronRightIcon
                aria-hidden
                className="text-muted-foreground size-4 shrink-0"
              />
            </Link>
          </li>
          <li>
            <CategoriesRow
              share={share}
              onOpen={() => setCategoriesOpen(true)}
            />
          </li>
        </ul>
      </Group>

      <Button
        variant="danger"
        className="mt-2 w-full"
        onClick={() => setStopping(true)}
      >
        Arrêter le partage
      </Button>
      <ConfirmDialog
        open={stopping}
        onOpenChange={setStopping}
        title="Arrêter le partage ?"
        description="Les mois déjà partagés restent."
        confirmLabel="Arrêter"
        variant="danger"
        loading={stop.isPending}
        onConfirm={() => stop.mutate()}
      />

      <CarSheet
        share={share}
        car={car}
        onOpenChange={(open) => {
          if (!open) setCar(null)
        }}
      />
      <CategoriesSheet
        share={share}
        open={categoriesOpen}
        onOpenChange={setCategoriesOpen}
      />
    </div>
  )
}

/** « Pleins »: the categories whose expenses are fills, named at its end. */
function CategoriesRow({
  share,
  onOpen,
}: {
  share: FuelShareDto
  onOpen: () => void
}) {
  const categories = useQuery(categoriesQuery)
  const names = (categories.data ?? [])
    .filter((category) => share.categoryIds.includes(category.id))
    .map((category) => category.name)
  return (
    <button type="button" className={cn(ROW_BUTTON, ROW)} onClick={onOpen}>
      <IconDisc shape="tile" size="md" color="var(--chart-2)">
        <FuelIcon strokeWidth={2.4} />
      </IconDisc>
      <span className="shrink-0 font-medium">Pleins</span>
      <span className="text-muted-foreground min-w-0 flex-1 truncate text-right">
        {names.join(', ')}
      </span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-4 shrink-0"
      />
    </button>
  )
}
