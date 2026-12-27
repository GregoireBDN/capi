import type { WelcomeAccountKind } from '@capi/shared/welcome'
import {
  Badge,
  Button,
  IconDisc,
  SegmentedControl,
  SegmentedControlItem,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import { FileUpIcon, LandmarkIcon, WalletIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { BankPicker, bankConnectionsQuery } from '#/components/bank-connections'
import { accountsQuery, isImportedAccount } from '#/lib/queries'
import { Later, StepTitle } from './parts'

const STATEMENT_TYPES =
  '.csv,text/csv,text/comma-separated-values,application/vnd.ms-excel,.pdf,application/pdf'

function Way({
  icon,
  label,
  soon = false,
  onSelect,
}: {
  icon: ReactNode
  label: string
  /** Not there yet: shown, greyed, « Bientôt ». */
  soon?: boolean
  onSelect?: () => void
}) {
  return (
    <button
      type="button"
      disabled={soon}
      onClick={onSelect}
      className={cn(
        // A row on a phone, so the three fit on one screen; a tile from `sm`.
        'card-surface rounded-card relative flex min-h-[4.5rem] w-full items-center gap-3 p-3 text-left font-medium sm:min-h-28 sm:flex-col sm:justify-center sm:gap-2 sm:text-center',
        soon && 'text-muted-foreground shadow-none',
      )}
    >
      <IconDisc
        color={soon ? null : 'var(--primary)'}
        tone={soon ? 'muted' : 'tint'}
        size="lg"
      >
        {icon}
      </IconDisc>
      <span className="cap-trim">{label}</span>
      {soon && (
        <Badge
          variant="secondary"
          className="ml-auto sm:absolute sm:top-2 sm:right-2 sm:ml-0"
        >
          Bientôt
        </Badge>
      )}
    </button>
  )
}

/** The file picker a tile opens at once: one statement, CSV or PDF. */
function useStatementPicker(onFile: (file: File) => void) {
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
 * 1. The only choice: where the operations come from. « Relier ma banque »
 * is always shown, greyed with « Bientôt » until a bank can be connected
 * (the owner, 2026-12-27); a statement opens the file picker at once; a
 * balance is typed on the next screen.
 */
export function WaysStep({
  name,
  onFile,
  onBalance,
}: {
  name: string
  onFile: (file: File) => void
  onBalance: () => void
}) {
  const banks = useQuery(bankConnectionsQuery)
  const accounts = useQuery(accountsQuery)
  const picker = useStatementPicker(onFile)
  const [picking, setPicking] = useState(false)
  const withBank = banks.data?.available === true
  return (
    <>
      <StepTitle title={`Bienvenue, ${name}`} note="Regardons ton mois." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Way
          icon={<LandmarkIcon />}
          label="Relier ma banque"
          soon={!withBank}
          onSelect={() => setPicking(true)}
        />
        <Way
          icon={<FileUpIcon />}
          label="Déposer un relevé"
          onSelect={picker.open}
        />
        <Way
          icon={<WalletIcon />}
          label="Taper mon solde"
          onSelect={onBalance}
        />
      </div>
      {picker.field}
      <div className="mt-auto sm:mt-0">
        <Later />
      </div>
      {withBank && (
        <BankPicker
          open={picking}
          accounts={(accounts.data ?? []).filter(isImportedAccount)}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  )
}

/**
 * « Ajouter un compte », after the first: its kind (another checking
 * account or a savings account), then the same two ways. The account is
 * made and named for the user.
 */
export function AnotherStep({
  onFile,
  onBalance,
  onBack,
}: {
  onFile: (kind: WelcomeAccountKind, file: File) => void
  onBalance: (kind: WelcomeAccountKind) => void
  onBack: () => void
}) {
  const [kind, setKind] = useState<WelcomeAccountKind>('savings')
  const picker = useStatementPicker((file) => onFile(kind, file))
  return (
    <>
      <StepTitle title="Un autre compte" />
      <SegmentedControl
        fullWidth
        aria-label="Type de compte"
        value={kind}
        onValueChange={setKind}
      >
        <SegmentedControlItem value="savings">Livret</SegmentedControlItem>
        <SegmentedControlItem value="checking">
          Compte courant
        </SegmentedControlItem>
      </SegmentedControl>
      <div className="grid gap-4 sm:grid-cols-2">
        <Way
          icon={<FileUpIcon />}
          label="Déposer un relevé"
          onSelect={picker.open}
        />
        <Way
          icon={<WalletIcon />}
          label="Taper son solde"
          onSelect={() => onBalance(kind)}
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
