import {
  coverageMonths,
  groupByAccount,
  missingMonths,
} from '@capi/shared/statements'
import { currentDay } from '@capi/shared/calendar'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Skeleton } from '@capi/ui'
import type { AccountDto, ImportDetailDto } from '#/api'
import { PageHeader } from '#/components/app-shell'
import { LoadError } from '#/components/errors'
import { AccountLogo, SectionTitle } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { useAddFiles } from './add-files'
import type { OnDocuments } from './add-files'
import {
  accountsQuery,
  importQuery,
  importsQuery,
  isImportedAccount,
} from './api'
import { AccountImportsList } from './AccountImportsList'
import { BalanceGaps, BalanceStatus } from './BalanceGaps'
import { useImportActions } from './import-actions'
import { AccountMonths } from './ImportedMonths'

/**
 * `/import/account/<id>`: one account's statements, a page of its own under
 * Relevés: its twelve months, the days where its balances do not follow on,
 * then each import with « Annuler ».
 */
export function ImportAccountPage({
  accountId,
  onDocuments,
}: {
  accountId: string
  /** Files to file first (#1647), added to this account. */
  onDocuments: OnDocuments
}) {
  const accounts = useQuery(accountsQuery)
  const history = useQuery(importsQuery)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const actions = useImportActions((detail: ImportDetailDto) => {
    queryClient.setQueryData(importQuery(detail.id).queryKey, detail)
    void navigate({ to: ROUTES.importReview, params: { importId: detail.id } })
  })
  const account = accounts.data?.find(({ id }) => id === accountId)
  const header = (
    <PageHeader
      title={account?.name ?? 'Relevés'}
      description={account?.institution ?? undefined}
      back={{ label: 'Relevés', to: ROUTES.import }}
      leading={account && <AccountLogo type={account.type} back />}
    />
  )
  if (accounts.isPending || history.isPending) {
    return (
      <div className="space-y-6">
        {header}
        <Skeleton className="h-64 w-full" aria-label="Chargement" />
      </div>
    )
  }
  const failed = accounts.isError ? accounts : history.isError ? history : null
  if (failed || !history.data) {
    if (!failed) return null
    return (
      <div className="space-y-6">
        {header}
        <LoadError error={failed.error} onRetry={() => failed.refetch()} />
      </div>
    )
  }
  const today = currentDay()
  const group = groupByAccount(
    account ? [account] : [],
    history.data.filter((item) => item.accountId === accountId),
  ).at(0)
  if (!group) return <div className="space-y-6">{header}</div>
  return (
    <div className="space-y-6">
      {header}
      {/* On the page itself, no card (the owner, 2026-12-26): the months are
          white discs with their own light shadow. */}
      <section aria-label="Mois importés" className="space-y-2">
        <SectionTitle
          title={
            // « Mois » alone on the narrowest phones, where the pill needs
            // the room.
            <>
              Mois<span className="max-[360px]:hidden"> importés</span>
            </>
          }
          end={
            <BalanceStatus
              group={group}
              missing={missingMonths(coverageMonths(group.imports, today))}
            />
          }
        />
        <AccountMonths group={group} today={today} />
        <BalanceGaps group={group} today={today} />
      </section>
      <section aria-label="Imports" className="space-y-2">
        <SectionTitle title="Imports" />
        <AccountImportsList
          group={group}
          today={today}
          busyId={actions.busyId}
          onUndo={actions.undo}
          onDiscard={actions.discard}
          onResume={actions.resume}
        />
      </section>
      {actions.dialog}
      <AddHere
        accounts={accounts.data ?? []}
        accountId={accountId}
        onDocuments={onDocuments}
      />
    </div>
  )
}

/** « Ajouter un relevé » to this account, as in the app (#1650). */
function AddHere({
  accounts,
  accountId,
  onDocuments,
}: {
  accounts: readonly AccountDto[]
  accountId: string
  onDocuments: OnDocuments
}) {
  const takers = accounts.filter((a) => isImportedAccount(a) && !a.archivedAt)
  const files = useAddFiles({ accounts: takers, accountId, onDocuments })
  if (!takers.some(({ id }) => id === accountId)) return null
  return (
    <>
      {files.link}
      {files.place}
      {files.foot}
    </>
  )
}
