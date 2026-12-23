import { Button, EmptyState, Spinner } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { FileUpIcon, RepeatIcon, ScanSearchIcon } from 'lucide-react'
import { ROUTES } from '#/lib/routes'

/**
 * Abonnements with nothing on it: a statement to import or a new search;
 * `filtered` on an account (an old link, #1277), the way to all of them.
 */
export function NoSubscription({
  filtered,
  searching,
  onSearch,
}: {
  filtered: boolean
  searching: boolean
  onSearch: () => void
}) {
  if (filtered) {
    return (
      <EmptyState
        icon={<RepeatIcon />}
        tone="var(--chart-7)"
        title="Rien sur ce compte"
        actions={
          <Button asChild size="lg">
            <Link to={ROUTES.subscriptions}>Tous les abonnements</Link>
          </Button>
        }
      />
    )
  }
  return (
    <EmptyState
      icon={searching ? <Spinner /> : <RepeatIcon />}
      tone="var(--chart-7)"
      title={searching ? 'Recherche en cours…' : 'Pas encore d’abonnement'}
      actions={
        searching ? undefined : (
          <>
            <Button asChild size="lg">
              <Link to={ROUTES.import}>
                <FileUpIcon aria-hidden />
                Importer un relevé
              </Link>
            </Button>
            <Button
              ghost
              size="sm"
              iconStart={<ScanSearchIcon />}
              onClick={onSearch}
            >
              Relancer la recherche
            </Button>
          </>
        )
      }
    />
  )
}
