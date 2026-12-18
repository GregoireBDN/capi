import { Button, ConfirmDialog, EmptyState, Skeleton } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheckIcon, KeyRoundIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type {
  CaptureInboxLineDto,
  CategoryDto,
  TransactionKind,
} from '#/api/types.gen'
import { ConnectSheet } from '#/components/access'
import { accessTokensQuery } from '#/components/access-tokens'
import { PageHeader } from '#/components/app-shell'
import {
  CategoryPickerSheet,
  manualSuggestionsQuery,
} from '#/components/categories'
import { RuleFromCorrectionDialog } from '#/components/transactions'
import { useAuth } from '#/lib/auth-context'
import { currentDay } from '#/lib/calendar'
import { categoriesQuery } from '#/lib/queries'
import { CaptureLine } from './CaptureLine'
import { captureKind, discCategories } from './capture-view'
import {
  captureInboxQuery,
  confirmCapture,
  deleteCapture,
  refreshAfterCapture,
} from './queries'

interface Filed {
  line: CaptureInboxLineDto
  category: CategoryDto
}

/**
 * « À confirmer » (#1017): the payments captured on the phone (Apple Pay,
 * dictation, a screenshot, Claude), waiting to be filed. One card each,
 * oldest first; pick a category, then « Valider » files it (and offers a
 * rule for the merchant), the bin deletes a wrong one. The bank row replaces a filed
 * line when the statement is imported. Reached from « À faire », whose
 * count the Menu tab carries.
 */
export function CapturePage() {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const inbox = useQuery(captureInboxQuery)
  const categories = useQuery(categoriesQuery).data ?? []
  const mostUsed: Partial<Record<TransactionKind, string[]>> = {
    expense: useQuery(manualSuggestionsQuery('expense')).data?.categoryIds,
    income: useQuery(manualSuggestionsQuery('income')).data?.categoryIds,
  }
  const tokens = useQuery(accessTokensQuery)
  const [picking, setPicking] = useState<CaptureInboxLineDto | null>(null)
  const [deleting, setDeleting] = useState<CaptureInboxLineDto | null>(null)
  const [ruleFor, setRuleFor] = useState<Filed | null>(null)
  const [keyOpen, setKeyOpen] = useState(false)
  // The category picked on each card before « Valider », by line id.
  const [picked, setPicked] = useState<Record<string, string>>({})
  const lines = inbox.data ?? []
  const year = currentDay().slice(0, 4)

  const file = useMutation({
    mutationFn: ({ line, category }: Filed) =>
      confirmCapture(line.id, category.id),
    onSuccess: async (_, filed) => {
      await refreshAfterCapture(queryClient)
      // The rule's own category needs no new rule.
      if (filed.category.id === filed.line.categoryId) return
      toast.success(`Classé dans ${filed.category.name}`, {
        action: {
          label: 'Toujours',
          onClick: () => setRuleFor(filed),
        },
      })
    },
    onError: () => toast.error('Impossible de classer ce paiement.'),
  })
  const remove = useMutation({
    mutationFn: (line: CaptureInboxLineDto) => deleteCapture(line.id),
    onSuccess: () => refreshAfterCapture(queryClient),
    onError: () => toast.error('Impossible de supprimer ce paiement.'),
  })
  const busy = file.isPending || remove.isPending
  const hasKey = (tokens.data ?? []).some((token) => token.scope === 'capture')

  return (
    <div className="@container space-y-4">
      <PageHeader
        title="À confirmer"
        description="Choisis la catégorie, puis valide."
        actions={[
          {
            label: 'Clé de capture',
            icon: <KeyRoundIcon />,
            onSelect: () => setKeyOpen(true),
          },
        ]}
      />
      {inbox.isPending ? (
        <Skeleton
          className="h-48 rounded-xl"
          aria-busy="true"
          aria-label="Chargement"
        />
      ) : inbox.isError ? (
        <p className="text-destructive text-sm">
          Impossible de charger les paiements à confirmer.
        </p>
      ) : lines.length === 0 ? (
        <EmptyInbox hasKey={hasKey} onKey={() => setKeyOpen(true)} />
      ) : (
        <ul aria-label="Paiements à confirmer" className="space-y-2.5">
          {lines.map((line) => (
            <CaptureLine
              key={line.id}
              line={line}
              year={year}
              busy={busy}
              discs={discCategories(
                line,
                mostUsed[captureKind(line)] ?? [],
                categories,
              )}
              chosen={chosenFor(line, picked, categories)}
              onChoose={(category) =>
                setPicked((all) => ({ ...all, [line.id]: category.id }))
              }
              onConfirm={(category) => file.mutate({ line, category })}
              onMore={() => setPicking(line)}
              onDelete={() => setDeleting(line)}
            />
          ))}
        </ul>
      )}

      <PickSheet
        line={picking}
        categories={categories}
        value={
          picking ? (chosenFor(picking, picked, categories)?.id ?? null) : null
        }
        onClose={() => setPicking(null)}
        onPick={(line, categoryId) =>
          setPicked((all) => ({ ...all, [line.id]: categoryId }))
        }
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Supprimer ce paiement ?"
        description={deleting?.merchant}
        confirmLabel="Supprimer"
        variant="danger"
        loading={remove.isPending}
        onConfirm={async () => {
          if (deleting) await remove.mutateAsync(deleting)
          setDeleting(null)
        }}
      />
      {ruleFor && (
        <RuleFromCorrectionDialog
          open
          onOpenChange={(open) => {
            if (!open) setRuleFor(null)
          }}
          transaction={{
            rawLabel: ruleFor.line.merchant,
            merchant: ruleFor.line.merchant,
            amountCents: ruleFor.line.amountCents,
            accountId: ruleFor.line.accountId,
          }}
          category={ruleFor.category}
          onCreated={() => toast.success('Règle créée')}
        />
      )}
      <ConnectSheet
        target={keyOpen ? 'phone' : null}
        onClose={() => setKeyOpen(false)}
        email={user?.email ?? ''}
        takenNames={(tokens.data ?? []).map((token) => token.name)}
      />
    </div>
  )
}

/** Every category of the line's kind, for « … »: picks, never files. */
function PickSheet({
  line,
  categories,
  value,
  onClose,
  onPick,
}: {
  line: CaptureInboxLineDto | null
  categories: readonly CategoryDto[]
  value: string | null
  onClose: () => void
  onPick: (line: CaptureInboxLineDto, categoryId: string) => void
}) {
  return (
    <CategoryPickerSheet
      open={line !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={line ? `Classer ${line.merchant}` : 'Classer'}
      categories={categories}
      value={value}
      kinds={line ? [captureKind(line)] : undefined}
      onPick={(categoryId) => {
        if (line) onPick(line, categoryId)
        onClose()
      }}
    />
  )
}

/** The category a card shows: the one picked, else the rule's. */
function chosenFor(
  line: CaptureInboxLineDto,
  picked: Record<string, string>,
  categories: readonly CategoryDto[],
): CategoryDto | null {
  const id = picked[line.id] ?? line.categoryId
  return categories.find((category) => category.id === id) ?? null
}

/** Nothing waiting; without a capture key yet, the way to make one. */
function EmptyInbox({ hasKey, onKey }: { hasKey: boolean; onKey: () => void }) {
  return (
    <EmptyState
      icon={<CircleCheckIcon />}
      title="Rien à confirmer"
      tone="var(--success)"
      actions={
        hasKey ? undefined : (
          <Button type="button" iconStart={<KeyRoundIcon />} onClick={onKey}>
            Créer la clé de capture
          </Button>
        )
      }
    />
  )
}
