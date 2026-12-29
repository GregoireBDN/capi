import { Button, EmptyState, Skeleton } from '@capi/ui'
import { UserPlusIcon, UsersRoundIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { LoadError } from '#/components/errors'
import { useFigures } from '../figures'
import type { Figures } from '../figures'
import { ADMIN_PATHS } from '../paths'
import { AdminLink } from '../shell/AdminLink'

/** The figures once read; their loading, their error, and nobody yet. */
export function WithFigures({
  children,
}: {
  children: (figures: Figures) => ReactNode
}) {
  const { data, error, refetch } = useFigures()
  if (data && data.testers.length > 0) return children(data)
  if (data)
    return (
      <EmptyState
        icon={<UsersRoundIcon />}
        title="Pas encore de testeur"
        actions={
          <Button asChild size="lg">
            <AdminLink to={ADMIN_PATHS.testers}>
              <UserPlusIcon />
              Inviter
            </AdminLink>
          </Button>
        }
      />
    )
  if (error) return <LoadError error={error} onRetry={refetch} />
  return (
    <div role="status" aria-label="Chargement" className="space-y-5">
      <Skeleton className="rounded-card h-72" />
      <Skeleton className="rounded-card h-40" />
    </div>
  )
}
