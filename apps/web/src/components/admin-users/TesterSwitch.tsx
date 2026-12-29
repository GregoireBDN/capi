import { ConfirmDialog } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { AdminUserDto } from '#/api/types.gen'
import { SettingsGroup, SettingsSwitchRow } from '#/components/settings'
import { toast } from '#/lib/toast'
import { adminErrorMessage, adminUsersKeys, setTester } from './queries'

/**
 * « Testeur » (#1682): the owner picks who is counted. Taking someone off
 * deletes what was counted with their name, so it asks first.
 */
export function TesterSwitch({ user }: { user: AdminUserDto }) {
  const queryClient = useQueryClient()
  const [asking, setAsking] = useState(false)
  const save = useMutation({
    mutationFn: (tester: boolean) => setTester(user.id, tester),
    onSuccess: async (_, tester) => {
      setAsking(false)
      toast.success(
        tester ? `Testeur · ${user.name}` : `Plus testeur · ${user.name}`,
      )
      await queryClient.invalidateQueries({ queryKey: adminUsersKeys.admin })
    },
    onError: (error) => toast.error(adminErrorMessage(error)),
  })
  // On the switch at once, back where it was when the answer is no.
  const checked = save.isPending ? save.variables : user.testerSince !== null
  return (
    <>
      <SettingsGroup label="Test">
        <SettingsSwitchRow
          title="Testeur"
          state={
            checked
              ? undefined
              : user.usageRefused
                ? 'Refuse d’être compté'
                : 'Capi compte son temps et ses blocages'
          }
          checked={checked}
          onCheckedChange={(tester) =>
            tester ? save.mutate(true) : setAsking(true)
          }
        />
      </SettingsGroup>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        onConfirm={() => save.mutate(false)}
        loading={save.isPending}
        title={`Ne plus compter ${user.name} ?`}
        description="Son temps et ses blocages sont effacés. Son compte reste."
        confirmLabel="Ne plus compter"
      />
    </>
  )
}
