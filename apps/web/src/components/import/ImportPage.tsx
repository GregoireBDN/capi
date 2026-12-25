import { useQuery } from '@tanstack/react-query'
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Skeleton,
} from '@capi/ui'
import { FileUpIcon, InfoIcon } from 'lucide-react'
import { useState } from 'react'
import type { AccountDto, ImportDetailDto } from '#/api'
import {
  accountPageLead,
  PageHeader,
  menuPageLead,
  scrollAppTo,
} from '#/components/app-shell'
import { AccountSetupForm } from './AccountSetupForm'
import {
  FirstImportNotice,
  offersFirstImportNotice,
} from '#/components/privacy'
import { useAuth } from '#/lib/auth-context'
import { ModuleGate } from '#/lib/modules'
import { LoadError } from '#/components/errors'
import { accountsQuery, importsQuery, isImportedAccount } from './api'
import { ImportHistory } from './ImportHistory'
import { ImportPreview } from './ImportPreview'
import type { CommitOutcome } from './ImportPreview'
import { ImportSuccess } from './ImportSuccess'
import { UploadStep } from './UploadStep'
import type { QueueItem as Queued } from '@capi/shared/import-queue'
import {
  PayslipStep,
  QueueStrip,
  StatementStep,
  UnknownStep,
} from './DocumentQueue'

type QueueItem = Queued<File>

type Step =
  | { name: 'upload' }
  | { name: 'preview'; detail: ImportDetailDto; file?: File }
  | { name: 'done'; outcome: CommitOutcome; file?: File }

/** « ‹ » to the account the page was opened from (#1277), else to the menu. */
function pageLead(accounts: AccountDto[] | undefined, accountId?: string) {
  const from = accounts?.find((account) => account.id === accountId)
  return from
    ? accountPageLead(<FileUpIcon />, from)
    : menuPageLead(<FileUpIcon />)
}

/** « Suivant » while others wait; after a bank's, no other file to import. */
function anotherLabel({ source }: ImportDetailDto, hasNext: boolean) {
  if (hasNext) return 'Suivant'
  return source === 'bank_connection' ? 'Terminé' : undefined
}

/**
 * `/import`: account → upload → preview → commit, plus the import history.
 * `accountId` (from an account page) preselects the account, lists its
 * imports first and makes the account the way back (#1277). `bankId`: the
 * bank just connected, whose panel opens (#1314).
 */
export function ImportPage({
  accountId,
  bankId,
}: { accountId?: string; bankId?: string } = {}) {
  const accounts = useQuery(accountsQuery)
  const [step, setStep] = useState<Step>({ name: 'upload' })
  const { user } = useAuth()
  const history = useQuery(importsQuery)
  /** Closed for this visit (« J'ai compris » also dates it on the server). */
  const [noticeClosed, setNoticeClosed] = useState(false)
  const showNotice =
    !noticeClosed &&
    offersFirstImportNotice(user, history.data?.length) &&
    step.name === 'upload'
  const transactional = (accounts.data ?? []).filter(
    (a) => isImportedAccount(a) && !a.archivedAt,
  )

  /** Files dropped together (#793): one preview each, in order. */
  const [queue, setQueue] = useState<{
    items: QueueItem[]
    at: number
  } | null>(null)
  const current = queue?.items[queue.at]
  /** Accounts read from a bank together (#1314), after the one shown. */
  const [reads, setReads] = useState<ImportDetailDto[]>([])
  const hasNext =
    reads.length > 0 || (queue !== null && queue.at + 1 < queue.items.length)

  /** `file`: the file just dropped, kept to change its format (#433). */
  const openPreview = (detail: ImportDetailDto, file?: File) => {
    setStep({ name: 'preview', detail, file })
    scrollAppTo({ top: 0 })
  }
  const openReads = ([first, ...others]: ImportDetailDto[]) => {
    setReads(others)
    openPreview(first)
  }
  /** The next account read or file of the drop, or back to the start. */
  const next = () => {
    if (reads.length > 0) return openReads(reads)
    setQueue(queue && hasNext ? { ...queue, at: queue.at + 1 } : null)
    setStep({ name: 'upload' })
    scrollAppTo({ top: 0 })
  }

  let main: React.ReactNode
  if (step.name === 'preview') {
    main = (
      <ImportPreview
        key={step.detail.id}
        detail={step.detail}
        file={step.file}
        onReplaced={(detail) => openPreview(detail, step.file)}
        onCommitted={(outcome) => {
          setStep({ name: 'done', outcome, file: step.file })
          scrollAppTo({ top: 0 })
        }}
        onClosed={next}
      />
    )
  } else if (step.name === 'done') {
    main = (
      <ImportSuccess
        outcome={step.outcome}
        file={step.file}
        anotherLabel={anotherLabel(step.outcome.detail, hasNext)}
        onAnother={next}
      />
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
          onSkip={next}
        />
      ) : current.kind === 'payslip' ? (
        <PayslipStep key={key} item={current} onDone={next} />
      ) : (
        <UnknownStep key={key} item={current} onNext={next} />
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
        onQueue={(items) => {
          if (items.length > 0) setQueue({ items, at: 0 })
        }}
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
        <QueueStrip
          items={queue.items}
          at={step.name === 'done' ? queue.at + 1 : queue.at}
        />
      )}
      {main}
      {showNotice && (
        <FirstImportNotice onClose={() => setNoticeClosed(true)} />
      )}
      <ImportHistory
        accounts={transactional}
        firstId={accountId}
        onResume={(detail) => openPreview(detail)}
        activeId={step.name === 'preview' ? step.detail.id : undefined}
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
