import { Skeleton } from '@capi/ui'

/** The folders' places while the vault or its documents load. */
export function DocumentsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Chargement des documents"
      className="space-y-3"
    >
      <Skeleton className="rounded-card h-16" />
      <Skeleton className="rounded-card h-16" />
      <Skeleton className="rounded-card h-16" />
    </div>
  )
}
