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
import type { ReactNode } from 'react'
import type { AccountDto } from '#/api'
import {
  accountPageLead,
  PageHeader,
  menuPageLead,
} from '#/components/app-shell'
import { RenewCards } from '#/components/bank-connections'
import { AccountSetupForm } from './AccountSetupForm'
import {
  FirstImportNotice,
  offersFirstImportNotice,
} from '#/components/privacy'
import { useAuth } from '#/lib/auth-context'
import { ModuleGate } from '#/lib/modules'
import { LoadError } from '#/components/errors'
import { accountsQuery, importsQuery, isImportedAccount } from './api'
import { AccountCards } from './AccountCards'
import { useAddFiles } from './add-files'
import type { OnDocuments } from './add-files'
import { severalSteps, useImportRun } from './import-run'
import { useOpenReads } from './open-reads'
import { SavedFormats } from './SavedFormats'
import { YearCard } from './YearCard'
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
 * `/import` (#1650): the year on its pale blue card with the bank, a card
 * per account, then « Ajouter un relevé » at the bottom of the screen. A
 * statement read is confirmed on its own page (`/import/<id>`). `accountId`
 * (from an account page) lists the account first, takes the files and is the
 * way back (#1277). `bankId`: the bank just connected, whose panel opens
 * (#1314). `onDocuments`: files to file first (#1647).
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
  onDocuments: OnDocuments
}) {
  const accounts = useQuery(accountsQuery)
  const transactional = (accounts.data ?? []).filter(
    (a) => isImportedAccount(a) && !a.archivedAt,
  )
  const { list } = useImportRun()
  const waits = list !== null && currentStep(list) !== undefined

  let main: ReactNode
  if (accounts.isPending) {
    main = (
      <Skeleton className="h-64 w-full" aria-label="Chargement des comptes" />
    )
  } else if (accounts.isError) {
    main = (
      <LoadError error={accounts.error} onRetry={() => accounts.refetch()} />
    )
  } else if (waits && !severalSteps(list)) {
    // One file alone: read in place, its preview opens by itself.
    main = <StepCard list={list} accounts={transactional} alone />
  } else if (transactional.length === 0) {
    main = <AccountSetupForm />
  } else {
    main = (
      <Statements
        accounts={transactional}
        accountId={accountId}
        bankId={bankId}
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
      {waits && severalSteps(list) && <NextSteps words={doneWords(list)} />}
      {main}
    </div>
  )
}

/** Files added together, not done with yet: back to « La suite ». */
function NextSteps({ words }: { words: string }) {
  const navigate = useNavigate()
  return (
    <ItemRow
      variant="card"
      leading={
        <IconDisc color="var(--primary)" tone="tint" size="lg">
          <ListChecksIcon />
        </IconDisc>
      }
      title="La suite"
      subtitle={words}
      onClick={() => void navigate({ to: ROUTES.importNext })}
    />
  )
}

/** The page itself, once an account takes a statement. */
function Statements({
  accounts,
  accountId,
  bankId,
  onDocuments,
}: {
  accounts: AccountDto[]
  accountId?: string
  bankId?: string
  onDocuments: OnDocuments
}) {
  const files = useAddFiles({ accounts, accountId, onDocuments })
  const openReads = useOpenReads()
  return (
    <div
      {...files.drop}
      className="flex flex-col gap-6 max-md:min-h-[calc(100svh-15rem)]"
    >
      <div className="space-y-3">
        <YearCard accounts={accounts} bankId={bankId} onReads={openReads} />
        <RenewCards />
        <AccountCards
          accounts={accounts}
          firstId={accountId}
          onAdd={files.add}
        />
        <SavedFormats />
        {files.link}
      </div>
      <Notice />
      {files.place}
      {files.foot}
    </div>
  )
}

/** The testers' notice, before a first import (#670). */
function Notice() {
  const { user } = useAuth()
  const history = useQuery(importsQuery)
  /** Closed for this visit (« J'ai compris » also dates it on the server). */
  const [closed, setClosed] = useState(false)
  if (closed || !offersFirstImportNotice(user, history.data?.length))
    return null
  return <FirstImportNotice onClose={() => setClosed(true)} />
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
