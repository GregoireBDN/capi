import { queryOptions } from '@tanstack/react-query'
import { emailAdminControllerStatus } from '#/api'
import { unwrap } from '#/lib/queries'

/** Réglages › Emails (#677): shown to the admin only. */
export const emailStatusQuery = queryOptions({
  queryKey: ['email', 'status'] as const,
  queryFn: () => unwrap(emailAdminControllerStatus({ throwOnError: false })),
})
