import {
  WELCOME_ACCOUNT_KINDS,
  WELCOME_KIND_NAMES,
  kindTakesStatement,
} from '@capi/shared/welcome'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { Badge, Button, ChoiceTiles, IconDisc } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRightIcon,
  FileUpIcon,
  LandmarkIcon,
  WalletIcon,
} from 'lucide-react'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { BankPicker, bankConnectionsQuery } from '#/components/bank-connections'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { accountsQuery, isImportedAccount } from '#/lib/queries'
import { StepTitle } from './parts'

const STATEMENT_TYPES =
  '.csv,text/csv,text/comma-separated-values,application/vnd.ms-excel,.pdf,application/pdf'

/**
 * A way as a row: a white card, its icon, its name on one line, an arrow.
 * Not there yet (`soon`): on the page, greyed, « Bientôt » in the arrow's
 * place.
 */
function Way({
  icon,
  label,
  color,
  soon = false,
  onSelect,
}: {
  icon: ReactNode
  label: string
  /** Its icon's colour (any CSS colour). */
  color: string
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
        'flex min-h-10 w-full min-w-0 items-center gap-2 px-1.5 text-left text-[0.75rem] font-semibold whitespace-nowrap min-[360px]:min-h-12 min-[360px]:gap-3 min-[360px]:px-3 min-[360px]:text-base',
        'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
        soon
          ? 'text-muted-foreground rounded-card'
          : 'card-surface rounded-card active:translate-y-px',
      )}
    >
      <IconDisc color={soon ? null : color} tone={soon ? 'muted' : 'tint'}>
        {icon}
      </IconDisc>
      <span className="cap-trim min-w-0 flex-1">{label}</span>
      {soon ? (
        <Badge variant="secondary">Bientôt</Badge>
      ) : (
        <ArrowRightIcon aria-hidden className="text-muted-foreground size-4" />
      )}
    </button>
  )
}

/**
 * The first way, the one Capi is made for: a large card in the action
 * colour (the owner's « Grande carte bleue », 2026-12-27).
 */
function StatementCard({ onSelect }: { onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        // A row under 360px, so the three ways fit 320 × 568.
        'key-primary rounded-card relative flex w-full items-center gap-3 overflow-hidden p-3 text-left min-[360px]:min-h-[7.5rem] min-[360px]:flex-col min-[360px]:items-start min-[360px]:justify-between min-[360px]:p-3.5',
        'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] active:translate-y-px',
      )}
    >
      <span
        aria-hidden
        className="bg-primary-foreground/10 absolute -top-10 -right-8 size-40 rounded-full"
      />
      <span
        aria-hidden
        className="bg-primary-foreground/10 absolute -right-2 -bottom-14 size-32 rounded-full"
      />
      <span className="bg-primary-foreground/20 relative flex size-11 shrink-0 items-center justify-center rounded-full [&_svg]:size-6">
        <FileUpIcon aria-hidden />
      </span>
      <span className="relative min-w-0">
        <span className="font-heading block text-[0.85rem] font-semibold whitespace-nowrap min-[360px]:text-xl">
          Déposer un relevé
        </span>
        <span className="block text-sm opacity-80">CSV ou PDF</span>
      </span>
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
 * 1. The only choice: where the operations come from, all of it on one
 * screen without scrolling. The statement is the large card and opens the
 * file picker at once; a balance is typed on the next screen; « Relier ma
 * banque » is always shown, on one line, greyed with « Bientôt » until a
 * bank can be connected (the owner, 2026-12-27).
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
      <StepTitle big title={`Bienvenue, ${name}`} note="Regardons ton mois." />
      <StatementCard onSelect={picker.open} />
      <div className="grid gap-2">
        <Way
          icon={<WalletIcon />}
          label="Taper mon solde"
          color="var(--chart-3)"
          onSelect={onBalance}
        />
        <Way
          icon={<LandmarkIcon />}
          label="Relier ma banque"
          color="var(--chart-7)"
          soon={!withBank}
          onSelect={() => setPicking(true)}
        />
      </div>
      {picker.field}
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

const KIND_OPTIONS = WELCOME_ACCOUNT_KINDS.map((kind) => {
  const { icon: Icon, color } = ACCOUNT_TYPE_ICONS[kind]
  return { value: kind, label: WELCOME_KIND_NAMES[kind], icon: <Icon />, color }
})

/**
 * « Ajouter un compte », after the first: its kind (a savings account,
 * another checking account, an investment), then its ways: a statement or
 * a balance for a bank account, its value today for an investment. The
 * account is made and named for the user.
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
  const bank = kindTakesStatement(kind)
  return (
    <>
      <StepTitle title="Un autre compte" />
      <ChoiceTiles
        aria-label="Type de compte"
        options={KIND_OPTIONS}
        columns={2}
        value={kind}
        onValueChange={setKind}
      />
      <div className="grid gap-2">
        {bank && (
          <Way
            icon={<FileUpIcon />}
            label="Déposer un relevé"
            color="var(--primary)"
            onSelect={picker.open}
          />
        )}
        <Way
          icon={<WalletIcon />}
          label={bank ? 'Taper son solde' : 'Taper sa valeur'}
          color="var(--chart-3)"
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
