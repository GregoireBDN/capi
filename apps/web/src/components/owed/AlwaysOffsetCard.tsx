import { Card, CardContent, SettingSwitchRow } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRightIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { ContactOwedDto } from '#/api/types.gen'
import { afterOwedChanged, owedErrorMessage, updateContact } from './queries'

/**
 * « Toujours compenser » with someone (#484), alone in its card at the
 * bottom of their page: shown once they were owed both ways, or while on.
 * The offsets made are in « Les comptes » (⇆ on what they settled).
 */
export function AlwaysOffsetCard({ data }: { data: ContactOwedDto }) {
  const { contact } = data
  const queryClient = useQueryClient()
  const always = useMutation({
    mutationFn: (alwaysOffset: boolean) =>
      updateContact(contact.id, { alwaysOffset }),
    onSuccess: async (_, alwaysOffset) => {
      await afterOwedChanged(queryClient)
      toast.success(
        alwaysOffset
          ? `Compensé automatiquement avec ${contact.name}`
          : `Plus de compensation automatique avec ${contact.name}`,
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const both =
    data.owedToMe.totals.totalCents > 0 && data.iOwe.totals.totalCents > 0
  if (!both && !contact.alwaysOffset && data.offsets.length === 0) return null
  return (
    <Card size="sm">
      <CardContent>
        <SettingSwitchRow
          icon={ArrowLeftRightIcon}
          label="Toujours compenser"
          checked={always.isPending ? always.variables : contact.alwaysOffset}
          onCheckedChange={(checked) => always.mutate(checked)}
        />
      </CardContent>
    </Card>
  )
}
