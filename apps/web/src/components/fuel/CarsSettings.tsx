import {
  Button,
  ConfirmDialog,
  SegmentedControl,
  SegmentedControlItem,
  Skeleton,
  Slider,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CarFrontIcon,
  ChevronRightIcon,
  ContrastIcon,
  FuelIcon,
  PercentIcon,
  PlusIcon,
  UserIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { CarDto, FuelShareDto, FuelShareMode } from '#/api/types.gen'
import {
  afterFuelChanged,
  CarBadge,
  ContactAvatar,
  contactPartOf,
  owedErrorMessage,
  PotBar,
  removeFuelShare,
  updateFuelShare,
  useFuelShares,
} from '#/components/owed'
import { formatShortMonth } from '#/lib/calendar'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { categoriesQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { CarSheet } from './CarSheet'
import { CategoriesSheet } from './CategoriesSheet'
import { FuelStart } from './FuelStart'

/** « 9 cts/km » from tenths of a cent. */
export function costPerKmText(costPerKm: number | null): string | null {
  if (costPerKm === null) return null
  const cents = costPerKm / 10
  return `${cents.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} cts/km`
}

const MODES: { value: FuelShareMode; label: string; icon: typeof FuelIcon }[] =
  [
    { value: 'half', label: 'Moitié', icon: ContrastIcon },
    { value: 'percent', label: 'Pourcentage', icon: PercentIcon },
    { value: 'own_car', label: 'Chacun sa voiture', icon: CarFrontIcon },
  ]

/**
 * Réglages › Voitures (#963, the owner's « B · Cagnotte »): the latest
 * month's pot drawn on top, cut in two by the mode chosen under it (three
 * icons, saved at once; the bar redraws), then the cars, then who and which
 * categories. Only the months not shared out yet follow a change.
 */
export function CarsSettings() {
  const shares = useFuelShares()
  if (shares.isPending) return <Skeleton className="h-64 w-full rounded-xl" />
  if (shares.isError) {
    return (
      <p className="text-destructive text-sm">
        {owedErrorMessage(shares.error)}
      </p>
    )
  }
  const share = shares.data.shares.at(0)
  if (!share) return <FuelStart />
  return <ShareSettings share={share} />
}

function ShareSettings({ share }: { share: FuelShareDto }) {
  const queryClient = useQueryClient()
  const [mode, setMode] = useState(share.mode)
  const [bps, setBps] = useState(share.contactBps ?? 5_000)
  const [car, setCar] = useState<CarDto | 'new' | null>(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [stopping, setStopping] = useState(false)
  const name = share.contactName
  const save = useMutation({
    mutationFn: (body: { mode: FuelShareMode; contactBps?: number }) =>
      updateFuelShare(share.id, body),
    onSuccess: () => afterFuelChanged(queryClient),
    onError: (error) => {
      setMode(share.mode)
      toast.error(owedErrorMessage(error))
    },
  })
  const stop = useMutation({
    mutationFn: () => removeFuelShare(share.id),
    onSuccess: () => afterFuelChanged(queryClient),
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const pot = share.lastPot
  const contactCents = pot ? contactPartOf(pot, mode, bps) : 0

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-card space-y-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="flex -space-x-2">
            <span className="bg-primary text-primary-foreground ring-card flex size-8 items-center justify-center rounded-full ring-2">
              <UserIcon aria-hidden className="size-[0.7rem]" />
            </span>
            <ContactAvatar name={name} className="ring-card ring-2" />
          </span>
          <span className="text-muted-foreground min-w-0 truncate text-sm break-normal whitespace-nowrap">
            {pot ? formatShortMonth(pot.month) : null}
          </span>
          <span className="flex items-center gap-1 text-lg font-semibold whitespace-nowrap tabular-nums">
            <FuelIcon aria-hidden className="size-[0.75rem] text-amber-600" />
            {pot
              ? pot.potCents % 100 === 0
                ? formatWholeEuros(pot.potCents)
                : formatCents(pot.potCents)
              : '—'}
          </span>
        </div>
        <PotBar
          potCents={pot?.potCents ?? 0}
          contactCents={contactCents}
          contactName={name}
        />
        <SegmentedControl
          aria-label="Partage"
          fullWidth
          value={mode}
          onValueChange={(next) => {
            const value = next
            setMode(value)
            save.mutate(
              value === 'percent'
                ? { mode: value, contactBps: bps }
                : { mode: value },
            )
          }}
        >
          {MODES.map(({ value, label, icon: Icon }) => (
            <SegmentedControlItem key={value} value={value} aria-label={label}>
              <Icon />
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        {mode === 'percent' && (
          <Slider
            aria-label={`Part de ${name}`}
            min={0}
            max={100}
            step={5}
            value={[bps / 100]}
            onValueChange={([value]) => setBps(value * 100)}
            onValueCommit={([value]) =>
              save.mutate({ mode: 'percent', contactBps: value * 100 })
            }
          />
        )}
      </div>

      <ul className="glass-card rounded-card p-2">
        {share.cars.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className="hover:bg-muted/60 flex min-h-14 w-full items-center gap-3 rounded-2xl px-2 text-left"
              onClick={() => setCar(row)}
            >
              <CarBadge car={row} contactName={name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{row.name}</span>
                {row.costPerKm !== null && (
                  <span className="text-muted-foreground text-sm">
                    {costPerKmText(row.costPerKm)}
                  </span>
                )}
              </span>
              {row.driver === 'me' ? (
                <span className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-full">
                  <UserIcon aria-hidden className="size-[0.7rem]" />
                </span>
              ) : (
                <ContactAvatar name={name} />
              )}
            </button>
          </li>
        ))}
        <li>
          <Button
            variant="secondary"
            ghost
            className="w-full justify-start"
            onClick={() => setCar('new')}
          >
            <PlusIcon /> Ajouter une voiture
          </Button>
        </li>
      </ul>

      <ul className="glass-card rounded-card p-2">
        <li>
          <Link
            to={ROUTES.owedContact}
            params={{ contactId: share.contactId }}
            className="hover:bg-muted/60 flex min-h-12 items-center gap-3 rounded-2xl px-2"
          >
            <ContactAvatar name={name} />
            <span className="flex-1 truncate">{name}</span>
            <ChevronRightIcon
              aria-hidden
              className="text-muted-foreground size-4"
            />
          </Link>
        </li>
        <li>
          <CategoriesRow share={share} onOpen={() => setCategoriesOpen(true)} />
        </li>
      </ul>

      <Button
        variant="danger"
        ghost
        className="w-full"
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
    <button
      type="button"
      className="hover:bg-muted/60 flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 text-left"
      onClick={onOpen}
    >
      <span className="flex size-8 items-center justify-center rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-400">
        <FuelIcon aria-hidden className="size-[0.7rem]" />
      </span>
      <span className="flex-1 truncate">{names.join(', ') || 'Pleins'}</span>
      <ChevronRightIcon aria-hidden className="text-muted-foreground size-4" />
    </button>
  )
}
