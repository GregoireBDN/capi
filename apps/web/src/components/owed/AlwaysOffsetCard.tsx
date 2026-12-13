import { Card, CardContent, SettingSwitchRow } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRightIcon, HandCoinsIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { ContactOwedDto } from '#/api/types.gen'
import { afterOwedChanged, owedErrorMessage, updateContact } from './queries'

/**
 * The standing choices with someone, in one card at the bottom of their
 * page: « Toujours régler d'avance » (#1070) once something is shared with
 * them each month, or while on: their money in repays what they owe, then
 * pays their charges to come ahead; « Toujours compenser » (#484) once they
 * were owed both ways, or while on. The offsets made are in « Les comptes »
 * (⇆ on what they settled).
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
  const ahead = useMutation({
    mutationFn: (alwaysPayAhead: boolean) =>
      updateContact(contact.id, { alwaysPayAhead }),
    onSuccess: async (_, alwaysPayAhead) => {
      await afterOwedChanged(queryClient)
      toast.success(
        alwaysPayAhead
          ? `Virements de ${contact.name} réglés d’avance automatiquement`
          : `Plus de règlement d’avance automatique avec ${contact.name}`,
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const both =
    data.owedToMe.totals.totalCents > 0 && data.iOwe.totals.totalCents > 0
  const showOffset = both || contact.alwaysOffset || data.offsets.length > 0
  const showAhead =
    contact.alwaysPayAhead ||
    data.sharedItems.some((item) => item.direction === 'debit')
  if (!showOffset && !showAhead) return null
  return (
    <Card size="sm">
      <CardContent className="space-y-1">
        {showAhead && (
          <SettingSwitchRow
            icon={HandCoinsIcon}
            label="Toujours régler d’avance"
            checked={ahead.isPending ? ahead.variables : contact.alwaysPayAhead}
            onCheckedChange={(checked) => ahead.mutate(checked)}
          />
        )}
        {showOffset && (
          <SettingSwitchRow
            icon={ArrowLeftRightIcon}
            label="Toujours compenser"
            checked={always.isPending ? always.variables : contact.alwaysOffset}
            onCheckedChange={(checked) => always.mutate(checked)}
          />
        )}
      </CardContent>
    </Card>
  )
}
