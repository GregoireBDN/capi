import { Button, EmptyState, Skeleton } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheckIcon, KeyRoundIcon, SmartphoneNfcIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import type { CaptureInboxLineDto, TransactionKind } from '#/api/types.gen'
import { ConnectSheet } from '#/components/access'
import { accessTokensQuery } from '#/components/access-tokens'
import { PageHeader, PageTile } from '#/components/app-shell'
import { manualSuggestionsQuery } from '#/components/categories'
import { useAuth } from '#/lib/auth-context'
import { currentDay } from '@capi/shared/calendar'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { LoadError } from '#/components/errors'
import { cardAccounts, captureKinds } from '@capi/shared/captures'
import { CaptureLine } from './CaptureLine'
import { CaptureSheet } from './CaptureSheet'
import type { CaptureFiling } from './CaptureSheet'
import {
  captureInboxQuery,
  confirmCapture,
  deleteCapture,
  fileAlways,
  refreshAfterCapture,
} from './queries'

/**
 * « À confirmer » (#1017): the payments captured on the phone (Apple Pay,
 * dictation, a screenshot, Claude), waiting to be filed, oldest first. One
 * card each; a tap opens the payment's panel (`CaptureSheet`): its
 * category, « Toujours » for a rule, « Valider » or delete. The bank row
 * replaces a filed line when the statement is imported. Reached from
 * « À faire », whose count the Menu tab carries.
 */
export function CapturePage() {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const inbox = useQuery(captureInboxQuery)
  const categories = useQuery(categoriesQuery).data ?? []
  const accounts = cardAccounts(useQuery(accountsQuery).data ?? [])
  const mostUsed: Partial<Record<TransactionKind, string[]>> = {
    expense: useQuery(manualSuggestionsQuery('expense')).data?.categoryIds,
    income: useQuery(manualSuggestionsQuery('income')).data?.categoryIds,
  }
  const tokens = useQuery(accessTokensQuery)
  const [opened, setOpened] = useState<CaptureInboxLineDto | null>(null)
  const [keyOpen, setKeyOpen] = useState(false)
  const lines = inbox.data ?? []
  const year = currentDay().slice(0, 4)

  const file = useMutation({
    mutationFn: async ({
      line,
      category,
      always,
      accountId,
    }: CaptureFiling) => {
      await confirmCapture(line.id, category.id, accountId)
      // The payment is filed even when the rule cannot be made.
      if (always) await fileAlways(line.merchant, category.id).catch(() => {})
    },
    onSuccess: async (_, { category }) => {
      setOpened(null)
      await refreshAfterCapture(queryClient)
      toast.success(`Classé dans ${category.name}`)
    },
    onError: () => toast.error('Paiement pas classé, réessayez'),
  })
  const remove = useMutation({
    mutationFn: (line: CaptureInboxLineDto) => deleteCapture(line.id),
    onSuccess: async () => {
      setOpened(null)
      await refreshAfterCapture(queryClient)
      toast.success('Paiement supprimé')
    },
    onError: () => toast.error('Paiement pas supprimé, réessayez'),
  })
  const hasKey = (tokens.data ?? []).some((token) => token.scope === 'capture')

  return (
    <div className="@container space-y-4">
      <PageHeader
        title="À confirmer"
        leading={<PageTile icon={<SmartphoneNfcIcon />} />}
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
        <LoadError error={inbox.error} onRetry={() => inbox.refetch()} />
      ) : lines.length === 0 ? (
        <EmptyInbox hasKey={hasKey} onKey={() => setKeyOpen(true)} />
      ) : (
        <ul aria-label="Paiements à confirmer" className="space-y-2.5">
          {lines.map((line) => (
            <CaptureLine
              key={line.id}
              line={line}
              year={year}
              onOpen={() => setOpened(line)}
            />
          ))}
        </ul>
      )}

      <CaptureSheet
        line={opened}
        categories={categories}
        accounts={accounts}
        mostUsed={
          opened
            ? captureKinds(opened).flatMap((kind) => mostUsed[kind] ?? [])
            : []
        }
        year={year}
        busy={file.isPending || remove.isPending}
        onClose={() => setOpened(null)}
        onConfirm={(filing) => file.mutate(filing)}
        onDelete={(line) => remove.mutate(line)}
      />
      <ConnectSheet
        target={keyOpen ? 'phone' : null}
        onClose={() => setKeyOpen(false)}
        email={user?.email ?? ''}
        takenNames={(tokens.data ?? []).map((token) => token.name)}
      />
    </div>
  )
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
