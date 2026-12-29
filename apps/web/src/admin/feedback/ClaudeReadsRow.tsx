import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { reportAccessControllerRead, reportAccessControllerSet } from '#/api'
import { adminUsersKeys } from '#/components/admin-users'
import { SettingsSwitchRow } from '#/components/settings'
import { unwrap } from '#/lib/queries'
import { toast } from '#/lib/toast'

const accessQuery = queryOptions({
  queryKey: [...adminUsersKeys.admin, 'testers-report'] as const,
  queryFn: () => unwrap(reportAccessControllerRead({ throwOnError: false })),
})

/**
 * « Claude lit les retours » (#1701): opens what the testers sent and their
 * figures to the owner's own account, for its MCP. Not there for an admin
 * without an account of their own.
 */
export function ClaudeReadsRow() {
  const client = useQueryClient()
  const access = useQuery(accessQuery).data
  const set = useMutation({
    mutationFn: (open: boolean) =>
      unwrap(
        reportAccessControllerSet({ body: { open }, throwOnError: false }),
      ),
    onSuccess: async (_data, open) => {
      await client.invalidateQueries({ queryKey: accessQuery.queryKey })
      toast.success(open ? 'Claude peut les lire' : 'Claude ne lit plus rien')
    },
  })
  if (!access) return null
  return (
    <SettingsSwitchRow
      tile={{ glyph: 'plugs-connected', tone: 'blue' }}
      title="Claude lit les retours"
      state="Sans prénom"
      checked={set.isPending ? set.variables : access.open}
      onCheckedChange={(open) => set.mutate(open)}
    />
  )
}
