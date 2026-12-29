import { currentStep, doneWords } from '@capi/shared/next-steps'
import { useQuery } from '@tanstack/react-query'
import {
  Button,
  IconDisc,
  ItemRow,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Skeleton,
} from '@capi/ui'
import { FileUpIcon, InfoIcon, ListChecksIcon } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import type { AccountDto } from '#/api'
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
import { accountsQuery, importsQuery, isImportedAccount } from './api'
import { ImportHistory } from './ImportHistory'
import { severalSteps, useImportRun } from './import-run'
import { useOpenPreview, useOpenReads } from './open-reads'
import { UploadStep } from './UploadStep'
import { ROUTES } from '#/lib/routes'
import { StepCard } from './StepCard'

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
 * bank just connected, whose panel opens (#1314). `onDocuments`: files to
 * file first (#1647).
 */
export function ImportPage({
  accountId,
  bankId,
  waiting,
  onDocuments,
}: {
  accountId?: string
  bankId?: string
  /** The documents not filed yet, to come back to (#1647). */
  waiting?: ReactNode
} & Pick<ComponentProps<typeof UploadStep>, 'onDocuments'>) {
  const accounts = useQuery(accountsQuery)
  const navigate = useNavigate()
  const { user } = useAuth()
  const history = useQuery(importsQuery)
  /** Closed for this visit (« J'ai compris » also dates it on the server). */
  const [noticeClosed, setNoticeClosed] = useState(false)
  const showNotice =
    !noticeClosed && offersFirstImportNotice(user, history.data?.length)
  const transactional = (accounts.data ?? []).filter(
    (a) => isImportedAccount(a) && !a.archivedAt,
  )
  const { list } = useImportRun()
  const waits = list !== null && currentStep(list) !== undefined
  const toNext = () => void navigate({ to: ROUTES.importNext })

  const openPreview = useOpenPreview()
  const openReads = useOpenReads()

  let main: React.ReactNode
  if (waits && !severalSteps(list)) {
    // One file alone: read in place, its preview opens by itself.
    main = <StepCard list={list} accounts={transactional} alone />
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
        onDocuments={onDocuments}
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
      {waiting}
      {waits && severalSteps(list) && (
        <ItemRow
          variant="card"
          leading={
            <IconDisc color="var(--primary)" tone="tint" size="lg">
              <ListChecksIcon />
            </IconDisc>
          }
          title="La suite"
          subtitle={doneWords(list)}
          onClick={toNext}
        />
      )}
      {main}
      {showNotice && (
        <FirstImportNotice onClose={() => setNoticeClosed(true)} />
      )}
      <ImportHistory accounts={transactional} firstId={accountId} />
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
