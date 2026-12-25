import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Skeleton,
} from '@capi/ui'
import { FileUpIcon, InfoIcon } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import type { AccountDto, ImportDetailDto } from '#/api'
import {
  accountPageLead,
  PageHeader,
  menuPageLead,
} from '#/components/app-shell'
import { AccountSetupForm } from './AccountSetupForm'
import {
  FirstImportNotice,
  offersFirstImportNotice,
} from '#/components/privacy'
import { useAuth } from '#/lib/auth-context'
import { ModuleGate } from '#/lib/modules'
import { LoadError } from '#/components/errors'
import {
  accountsQuery,
  importQuery,
  importsQuery,
  isImportedAccount,
} from './api'
import { ImportHistory } from './ImportHistory'
import {
  nextOfRun,
  previewOpened,
  setReads,
  startQueue,
  useImportRun,
} from './import-run'
import { UploadStep } from './UploadStep'
import { ROUTES } from '#/lib/routes'
import {
  PayslipStep,
  QueueStrip,
  StatementStep,
  UnknownStep,
} from './DocumentQueue'

/** « ‹ » to the account the page was opened from (#1277), else to the menu. */
function pageLead(accounts: AccountDto[] | undefined, accountId?: string) {
  const from = accounts?.find((account) => account.id === accountId)
  return from
    ? accountPageLead(<FileUpIcon />, from)
    : menuPageLead(<FileUpIcon />)
}

/**
 * `/import`: the bank or a file, then the accounts and what was imported.
 * A statement read is confirmed on its own page (`/import/<id>`).
 * `accountId` (from an account page) preselects the account, lists its
 * imports first and makes the account the way back (#1277). `bankId`: the
 * bank just connected, whose panel opens (#1314).
 */
export function ImportPage({
  accountId,
  bankId,
}: { accountId?: string; bankId?: string } = {}) {
  const accounts = useQuery(accountsQuery)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const history = useQuery(importsQuery)
  /** Closed for this visit (« J'ai compris » also dates it on the server). */
  const [noticeClosed, setNoticeClosed] = useState(false)
  const showNotice =
    !noticeClosed && offersFirstImportNotice(user, history.data?.length)
  const transactional = (accounts.data ?? []).filter(
    (a) => isImportedAccount(a) && !a.archivedAt,
  )
  const { queue } = useImportRun()
  const current = queue?.items[queue.at]

  /** The statement's own page; `file`: the file just dropped (#433). */
  const openPreview = (detail: ImportDetailDto, file?: File) => {
    previewOpened(detail.id, file)
    queryClient.setQueryData(importQuery(detail.id).queryKey, detail)
    void navigate({ to: ROUTES.importReview, params: { importId: detail.id } })
  }
  const openReads = ([first, ...others]: ImportDetailDto[]) => {
    setReads(others)
    openPreview(first)
  }

  let main: React.ReactNode
  if (current && queue.importId) {
    // Its page was left before the end: back to it, or on to the next.
    main = (
      <div className="flex flex-col gap-2">
        <Button
          size="lg"
          fullWidth
          onClick={() =>
            void navigate({
              to: ROUTES.importReview,
              params: { importId: queue.importId! },
            })
          }
        >
          Reprendre la validation
        </Button>
        <Button variant="secondary" ghost fullWidth onClick={nextOfRun}>
          Plus tard
        </Button>
      </div>
    )
  } else if (current) {
    const key = `${queue.at}`
    main =
      current.kind === 'statement' ? (
        <StatementStep
          key={key}
          item={current}
          accounts={transactional}
          onPreview={openPreview}
          onSkip={nextOfRun}
        />
      ) : current.kind === 'payslip' ? (
        <PayslipStep key={key} item={current} onDone={nextOfRun} />
      ) : (
        <UnknownStep key={key} item={current} onNext={nextOfRun} />
      )
  } else if (accounts.isPending) {
    main = (
      <Skeleton className="h-64 w-full" aria-label="Chargement des comptes" />
    )
  } else if (accounts.isError) {
    main = (
      <LoadError error={accounts.error} onRetry={() => accounts.refetch()} />
    )
  } else if (transactional.length === 0) {
    main = <AccountSetupForm />
  } else {
    main = (
      <UploadStep
        accounts={transactional}
        defaultAccountId={accountId}
        bankId={bankId}
        onReads={openReads}
        onPreview={openPreview}
        onQueue={startQueue}
      />
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relevés"
        {...pageLead(accounts.data, accountId)}
        titleAddon={<HowItWorks />}
      />
      {queue && queue.items.length > 1 && (
        <QueueStrip items={queue.items} at={queue.at} />
      )}
      {main}
      {showNotice && (
        <FirstImportNotice onClose={() => setNoticeClosed(true)} />
      )}
      <ImportHistory
        accounts={transactional}
        firstId={accountId}
        onResume={(detail) => openPreview(detail)}
      />
    </div>
  )
}

/**
 * What the page used to say in sentences (#540), one tap away: the formats,
 * the preview before anything is written, what undoing does.
 */
function HowItWorks() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          iconOnly
          variant="secondary"
          ghost
          className="touch-hitbox"
          aria-label="Comment ça marche"
        >
          <InfoIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-2 text-sm">
        <p>
          L’export CSV de la banque, le format standard, le relevé PDF du CIC ou
          une fiche de paie, lus sur le serveur. Plusieurs à la fois, 5 Mo
          chacun.
        </p>
        <ModuleGate id="assistant">
          <p>Un PDF que Capi ne sait pas lire passe par Claude.</p>
        </ModuleGate>
        <p>
          Rien n’est enregistré avant « Valider » ; les doublons sont écartés.
        </p>
        <p>
          Annuler un import supprime ses opérations et remet les saisies qu’il
          avait remplacées.
        </p>
      </PopoverContent>
    </Popover>
  )
}
