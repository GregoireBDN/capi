import {
  Alert,
  AlertDescription,
  Sheet,
  SheetContent,
  Skeleton,
  useIsMobile,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import type { IncomeSuggestionDto } from '#/api/types.gen'
import { formatMonth } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import { budgetErrorMessage } from './errors'
import { SuggestionRow, useSuggestionDrafts } from './suggestion-drafts'
import { fetchIncomeSuggestions } from './queries'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_SCREEN,
  SheetScroll,
} from '#/components/sheets'

interface IncomeSuggestionsSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Month the accepted lines apply from. */
  month: string
}

/** Where the suggested amount comes from, in words. */
function sourceText(item: IncomeSuggestionDto): string {
  if (item.currentPlannedCents !== null) {
    return `Déjà prévu : ${formatCents(item.currentPlannedCents)} (reporté)`
  }
  return `D’après ${item.sources.join(', ')}`
}

/**
 * « Préparer les revenus » (#315): next month's planned income, from the
 * plan carried over from the month before or, for the income categories
 * without one, the confirmed recurring credits (salary, benefits) at their
 * typical amount. Only the ticked lines are saved, from the month shown on.
 */
export function IncomeSuggestionsSheet({
  open,
  onOpenChange,
  month,
}: IncomeSuggestionsSheetProps) {
  const isMobile = useIsMobile()
  const suggestions = useQuery({
    queryKey: ['budgets', 'income-suggestions', month],
    queryFn: () => fetchIncomeSuggestions(month),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
  })
  const items = suggestions.data?.items ?? []
  const { draftOf, accepted, invalid, update, apply } = useSuggestionDrafts({
    items: suggestions.data?.items,
    month,
    preticked: (item) => item.currentPlannedCents === null,
    savedText: (count) =>
      plural(count, 'revenu prévu enregistré', 'revenus prévus enregistrés'),
    onSaved: () => onOpenChange(false),
  })

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : 'overflow-y-auto sm:max-w-md'}
      >
        <EditorHeader
          className="pb-0"
          title="Proposer les revenus"
          description={
            <>
              Le plan du mois précédent, ou vos revenus réguliers confirmés
              (salaire, aides) à leur montant habituel. Cochez ceux à garder, à
              partir de {formatMonth(month).toLowerCase()}.
            </>
          }
          action={
            items.length > 0
              ? {
                  label:
                    accepted.length === 0
                      ? 'Aucun revenu sélectionné'
                      : `Enregistrer ${plural(accepted.length, 'revenu')}`,
                  loading: apply.isPending,
                  disabled: accepted.length === 0 || invalid,
                  onClick: () => apply.mutate(),
                }
              : undefined
          }
        />

        <SheetScroll className="px-4">
          {suggestions.isPending && (
            <div className="space-y-2" aria-busy="true" aria-label="Chargement">
              {[0, 1].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          )}
          {suggestions.isError && (
            <Alert variant="destructive">
              <AlertDescription>
                {budgetErrorMessage(suggestions.error)}
              </AlertDescription>
            </Alert>
          )}
          {suggestions.isSuccess && items.length === 0 && (
            <p className="text-muted-foreground text-sm">
              Aucun revenu régulier confirmé à proposer. Confirmez votre salaire
              dans « Abonnements », ou ajoutez un revenu à la main.
            </p>
          )}
          {items.length > 0 && (
            <ul className="space-y-1" aria-label="Revenus proposés">
              {items.map((item) => (
                <SuggestionRow
                  key={item.categoryId}
                  item={item}
                  draft={draftOf(item.categoryId)}
                  update={update}
                  idPrefix="income-suggestion"
                  amountLabel="Prévu"
                >
                  <p className="text-muted-foreground pl-8 text-xs">
                    {sourceText(item)}
                  </p>
                </SuggestionRow>
              ))}
            </ul>
          )}
        </SheetScroll>
      </SheetContent>
    </Sheet>
  )
}
