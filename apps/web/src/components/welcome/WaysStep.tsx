import { WELCOME_KIND_NAMES } from '@capi/shared/welcome'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { Button } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { FileUpIcon, LandmarkIcon, WalletIcon } from 'lucide-react'
import { useRef } from 'react'
import { bankConnectionsQuery } from '#/components/bank-connections'
import { StepTitle, Way } from '#/components/steps'
import { ExampleCard } from './ExampleCard'

const STATEMENT_TYPES =
  '.csv,text/csv,text/comma-separated-values,application/vnd.ms-excel,.pdf,application/pdf'

/** The file picker a tile opens at once: one statement, CSV or PDF. */
export function useStatementPicker(onFile: (file: File) => void) {
  const input = useRef<HTMLInputElement>(null)
  return {
    open: () => input.current?.click(),
    field: (
      <input
        ref={input}
        type="file"
        accept={STATEMENT_TYPES}
        aria-label="Relevé à déposer"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Emptied, so the same file can be picked again.
          event.target.value = ''
          if (file) onFile(file)
        }}
      />
    ),
  }
}

/**
 * 1. The hello, then what Capi looks like once filled (`ExampleCard`,
 * #1910: an import takes time, the example comes first), and under it where
 * the operations come from, three ways at the foot of a phone. Each asks the bank next (the owner, 2026-12-30: « il
 * faut que je puisse choisir le nom de ma banque »): the statement
 * goes on to where its file is found, step by step; a balance
 * is typed after it; « Relier ma banque » is always shown, on one line,
 * paled with « Bientôt » until a bank can be connected (2026-12-27).
 */
export function WaysStep({
  name,
  onStatement,
  onBalance,
  onBank,
  onExample,
}: {
  name: string
  /** « Déposer un relevé »: the bank, its export, then the file. */
  onStatement: () => void
  onBalance: () => void
  onBank: () => void
  /** « Voir un exemple »: the demo, gesture by gesture (#1913). */
  onExample: () => void
}) {
  const banks = useQuery(bankConnectionsQuery)
  const withBank = banks.data?.available === true
  return (
    <>
      <StepTitle
        title={
          <>
            Bienvenue,
            <br />
            {name}.
          </>
        }
      />
      <ExampleCard onSelect={onExample} />
      <p className="text-muted-foreground mt-auto max-[359px]:text-[0.8rem] sm:mt-1">
        Ou commence avec tes chiffres
      </p>
      <div className="grid gap-2">
        <Way
          icon={<FileUpIcon />}
          label="Déposer un relevé"
          onSelect={onStatement}
        />
        <Way
          icon={<WalletIcon />}
          label="Taper mon solde"
          onSelect={onBalance}
        />
        <Way
          icon={<LandmarkIcon />}
          label="Relier ma banque"
          soon={!withBank}
          onSelect={onBank}
        />
      </div>
    </>
  )
}

/**
 * A bank account after the first, its kind touched in « Tu as »: its two
 * ways, a statement or a balance. The account is made and named for the
 * user.
 */
export function AnotherStep({
  kind,
  onFile,
  onBalance,
  onBack,
}: {
  kind: WelcomeAccountKind
  onFile: (file: File) => void
  onBalance: () => void
  onBack: () => void
}) {
  const picker = useStatementPicker(onFile)
  return (
    <>
      <StepTitle title={WELCOME_KIND_NAMES[kind]} />
      <div className="grid gap-2">
        <Way
          icon={<FileUpIcon />}
          label="Déposer un relevé"
          onSelect={picker.open}
        />
        <Way
          icon={<WalletIcon />}
          label="Taper son solde"
          onSelect={onBalance}
        />
      </div>
      {picker.field}
      <Button
        variant="secondary"
        ghost
        size="lg"
        fullWidth
        className="mt-auto sm:mt-0"
        onClick={onBack}
      >
        Retour
      </Button>
    </>
  )
}
