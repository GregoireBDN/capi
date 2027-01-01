import { WELCOME_KIND_NAMES } from '@capi/shared/welcome'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { Badge, Button, IconDisc } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRightIcon,
  FileUpIcon,
  LandmarkIcon,
  WalletIcon,
} from 'lucide-react'
import { useRef } from 'react'
import type { ReactNode } from 'react'
import { bankConnectionsQuery } from '#/components/bank-connections'
import { ExampleCard } from './ExampleCard'
import { StepTitle } from './parts'

const STATEMENT_TYPES =
  '.csv,text/csv,text/comma-separated-values,application/vnd.ms-excel,.pdf,application/pdf'

/**
 * A way as a row: a white card on the blue, its icon, its name on one
 * line, an arrow. The rows of one screen all look the same: the same blue
 * disc, no words under the name (the owner, 2027-01-01). Not there yet
 * (`soon`): on the page, a pale outline of itself, « Bientôt » in the
 * arrow's place.
 */
export function Way({
  icon,
  label,
  soon = false,
  onSelect,
}: {
  icon: ReactNode
  label: string
  soon?: boolean
  onSelect?: () => void
}) {
  return (
    <button
      type="button"
      disabled={soon}
      onClick={onSelect}
      className={cn(
        // Smaller under 360px, so the name and « Bientôt » stay on one line.
        'flex w-full min-w-0 items-center gap-2 px-2 text-left text-[0.75rem] font-semibold whitespace-nowrap min-[360px]:gap-3 min-[360px]:px-3 min-[360px]:text-base',
        'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
        'transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none',
        'rounded-card min-h-11 min-[360px]:min-h-[2.75rem]',
        soon ? 'track-surface text-foreground/85' : 'card-surface',
      )}
    >
      <IconDisc
        color={soon ? null : 'var(--primary)'}
        tone={soon ? 'muted' : 'tint'}
        className={cn(soon && 'bg-foreground/15 text-foreground')}
      >
        {icon}
      </IconDisc>
      <span className="cap-trim min-w-0 flex-1">{label}</span>
      {soon ? (
        <Badge
          variant="secondary"
          className="bg-foreground/15 text-foreground -mr-1 px-2"
        >
          Bientôt
        </Badge>
      ) : (
        <ArrowRightIcon aria-hidden className="text-muted-foreground size-4" />
      )}
    </button>
  )
}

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
