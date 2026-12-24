import {
  Alert,
  AlertDescription,
  Sheet,
  SheetContent,
  Skeleton,
  useIsMobile,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { formatMonth, ofMonth } from '@capi/shared/calendar'
import { plural } from '@capi/shared/plural'
import { PreparedLine } from './PreparedLine'
import { SuggestionRow, useSuggestionDrafts } from './suggestion-drafts'
import { budgetErrorMessage } from './errors'
import { SUGGEST_MONTHS } from '@capi/shared/budget-plan'
import { fetchSuggestions } from './queries'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_SCREEN,
  SheetScroll,
} from '#/components/sheets'

interface SuggestionsSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Month the accepted targets apply from. */
  month: string
}

/**
 * « Préparer le budget » (#999): each category's target is the month's
 * subscriptions and fixed charges (hatched) plus the average of the rest
 * over the last full months (one-offs excluded), to review, adjust and
 * accept one by one. Only the ticked categories are saved.
 */
export function SuggestionsSheet({
  open,
  onOpenChange,
  month,
}: SuggestionsSheetProps) {
  const isMobile = useIsMobile()
  const suggestions = useQuery({
    queryKey: ['budgets', 'suggestions', month, SUGGEST_MONTHS],
    queryFn: () => fetchSuggestions(month),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
  })
  const items = suggestions.data?.items ?? []
  const { draftOf, accepted, invalid, update, apply } = useSuggestionDrafts({
    items: suggestions.data?.items,
    month,
    preticked: (item) => item.currentTargetCents === null,
    savedText: (count) =>
      plural(count, 'budget enregistré', 'budgets enregistrés'),
    onSaved: () => onOpenChange(false),
  })

  const range = suggestions.data
  const period =
    range && range.months.length > 0
      ? `${formatMonth(range.months[0]).toLowerCase()} – ${formatMonth(range.months.at(-1)!).toLowerCase()}`
      : ''

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : 'overflow-y-auto sm:max-w-md'}
      >
        <EditorHeader
          className="pb-0"
          title={`Objectifs ${ofMonth(month)}`}
          description={
            <>
              Abonnements du mois + moyenne du reste
              {period && ` (${period})`}.
            </>
          }
          action={
            items.length > 0
              ? {
                  label:
                    accepted.length === 0
                      ? 'Aucun budget sélectionné'
                      : `Enregistrer ${plural(accepted.length, 'budget')}`,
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
              {[0, 1, 2].map((i) => (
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
              Pas assez de dépenses sur les {SUGGEST_MONTHS} derniers mois pour
              proposer des budgets. Importez vos relevés d’abord.
            </p>
          )}
          {items.length > 0 && (
            <ul className="space-y-1" aria-label="Propositions">
              {items.map((item) => (
                <SuggestionRow
                  key={item.categoryId}
                  item={item}
                  draft={draftOf(item.categoryId)}
                  update={update}
                  idPrefix="suggestion"
                  amountLabel="Objectif"
                >
                  <PreparedLine item={item} />
                </SuggestionRow>
              ))}
            </ul>
          )}
        </SheetScroll>
      </SheetContent>
    </Sheet>
  )
}
