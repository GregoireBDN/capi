import {
  ArrowLeftRight,
  CircleCheckBig,
  FileUp,
  SearchX,
} from 'lucide-react-native'
import { router } from 'expo-router'
import { formatMonth } from '@capi/shared/calendar'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'

/**
 * Nothing to list: the filters match nothing (reset them), the month has no
 * operation (go to the nearest one that has, or import a statement), or
 * there is none at all.
 */
export function EmptyList({
  filtered,
  month,
  nearest,
  onReset,
  onMonth,
}: {
  filtered: boolean
  /** The month shown; null over every date. */
  month: string | null
  /** The nearest month that holds something, if another one does. */
  nearest: string | null
  onReset: () => void
  onMonth: (month: string) => void
}) {
  if (filtered)
    return (
      <EmptyState icon={SearchX} title="Aucun résultat">
        <Button label="Réinitialiser les filtres" onPress={onReset} />
      </EmptyState>
    )
  return (
    <EmptyState
      icon={ArrowLeftRight}
      title={
        month
          ? `Rien en ${formatMonth(month).toLowerCase()}`
          : 'Pas encore d’opération'
      }
    >
      {nearest && (
        <Button
          label={`Voir ${formatMonth(nearest).toLowerCase()}`}
          onPress={() => onMonth(nearest)}
        />
      )}
      <Button
        kind={nearest ? 'quiet' : 'solid'}
        icon={FileUp}
        label="Importer un relevé"
        onPress={() => router.push('/import')}
      />
    </EmptyState>
  )
}

/** « À revoir » is empty (#322): everything is filed. */
export function ReviewDone({
  month,
  onAllDates,
  onLeave,
}: {
  month: string | null
  onAllDates: () => void
  onLeave: () => void
}) {
  const theme = useTheme()
  return (
    <EmptyState
      icon={CircleCheckBig}
      color={theme.good}
      title={
        month
          ? `Rien à revoir en ${formatMonth(month).toLowerCase()}`
          : 'Tout est à jour'
      }
    >
      {month && <Button label="Voir toutes les dates" onPress={onAllDates} />}
      <Button kind="quiet" label="Voir les opérations" onPress={onLeave} />
    </EmptyState>
  )
}
