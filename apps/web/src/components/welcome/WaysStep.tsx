import {
  WELCOME_ACCOUNT_KINDS,
  WELCOME_KIND_NAMES,
  kindTakesStatement,
} from '@capi/shared/welcome'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { Badge, Button, IconDisc } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRightIcon,
  ChevronRightIcon,
  EyeIcon,
  FileUpIcon,
  LandmarkIcon,
  WalletIcon,
} from 'lucide-react'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { bankConnectionsQuery } from '#/components/bank-connections'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { seeExample } from '#/lib/example'
import { toast } from '#/lib/toast'
import { PickRow, PickRows, StepTitle } from './parts'

const STATEMENT_TYPES =
  '.csv,text/csv,text/comma-separated-values,application/vnd.ms-excel,.pdf,application/pdf'

/**
 * A way as a row: a white card on the blue, its icon, its name on one
 * line, an arrow. With a few words under its name (`hint`) it is taller;
 * the ways of one screen all have them or none, so they are the same size
 * (the owner, 2026-12-30: one and two lines side by side « fait
 * bizarre »). The `first` one has its disc filled. Not there yet
 * (`soon`): on the page, a pale outline of itself, « Bientôt » in the
 * arrow's place.
 */
export function Way({
  icon,
  label,
  hint,
  color,
  first = false,
  soon = false,
  onSelect,
}: {
  icon: ReactNode
  label: string
  /** A few words under the name: what touching it does. */
  hint?: string
  /** Its icon's colour (any CSS colour). */
  color: string
  first?: boolean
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
        hint
          ? 'min-h-12 rounded-[1.2rem] min-[360px]:min-h-[3.3rem]'
          : 'rounded-card min-h-11 min-[360px]:min-h-[2.75rem]',
        soon ? 'track-surface text-foreground/85' : 'card-surface',
      )}
    >
      <IconDisc
        color={soon ? null : color}
        tone={soon ? 'muted' : first ? 'solid' : 'tint'}
        size={hint ? 'lg' : 'md'}
        className={cn(soon && 'bg-foreground/15 text-foreground')}
      >
        {icon}
      </IconDisc>
      <span className="min-w-0 flex-1">
        <span className={cn('block', !hint && 'cap-trim')}>{label}</span>
        {hint && (
          <span
            className={cn(
              'block text-[0.7rem] font-normal min-[360px]:text-sm',
              soon ? 'text-foreground/70' : 'text-muted-foreground',
            )}
          >
            {hint}
          </span>
        )}
      </span>
      {soon ? (
        <Badge variant="secondary" className="bg-foreground/15 text-foreground">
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
 * 1. The only choice: where the operations come from, all of it on one
 * screen without scrolling: the hello as a poster, the three ways at the
 * foot of a phone. Each asks the bank next (the owner, 2026-12-30: « il
 * faut que je puisse choisir le nom de ma banque »): the statement, the
 * large row, goes on to where its file is found, step by step; a balance
 * is typed after it; « Relier ma banque » is always shown, on one line,
 * paled with « Bientôt » until a bank can be connected (2026-12-27).
 * Under them, for who has no statement at hand, « Voir un exemple »
 * (#1538): Capi full of example figures, apart from the user's own.
 */
export function WaysStep({
  name,
  onStatement,
  onBalance,
  onBank,
}: {
  name: string
  /** « Déposer un relevé »: the bank, its export, then the file. */
  onStatement: () => void
  onBalance: () => void
  onBank: () => void
}) {
  const banks = useQuery(bankConnectionsQuery)
  const withBank = banks.data?.available === true
  const [opening, setOpening] = useState(false)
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
        note="Regardons ton mois."
      />
      <div className="mt-auto grid gap-2 sm:mt-0">
        <Way
          first
          icon={<FileUpIcon />}
          label="Déposer un relevé"
          hint="Guidé pas à pas"
          color="var(--primary)"
          onSelect={onStatement}
        />
        <Way
          icon={<WalletIcon />}
          label="Taper mon solde"
          hint="Un chiffre suffit"
          color="var(--chart-3)"
          onSelect={onBalance}
        />
        <Way
          icon={<LandmarkIcon />}
          label="Relier ma banque"
          hint="Tout arrive seul"
          color="var(--chart-7)"
          soon={!withBank}
          onSelect={onBank}
        />
        <Button
          variant="secondary"
          ghost
          size="lg"
          fullWidth
          iconStart={<EyeIcon aria-hidden />}
          loading={opening}
          onClick={() => {
            setOpening(true)
            seeExample().catch(() => {
              setOpening(false)
              toast.error('Exemple pas ouvert, réessayez')
            })
          }}
        >
          Voir un exemple
        </Button>
      </div>
    </>
  )
}

/** The kinds one a line, in two cards: bank accounts, then investments. */
const KIND_GROUPS = [
  {
    label: 'Au quotidien',
    kinds: WELCOME_ACCOUNT_KINDS.filter(kindTakesStatement),
  },
  {
    label: 'Placements',
    kinds: WELCOME_ACCOUNT_KINDS.filter((kind) => !kindTakesStatement(kind)),
  },
]

/**
 * « Ajouter un compte », after the first (the owner's « Lignes blanches »,
 * 2026-12-28): its kind, one a line in one blue, and touching it goes on
 * at once: a bank account to its two ways (a statement, a balance), an
 * investment straight to its value today. The account is made and named
 * for the user.
 */
export function AnotherStep({
  kind,
  onKind,
  onFile,
  onBalance,
  onBack,
}: {
  /** The bank account's kind whose ways show; null: the kinds. */
  kind: WelcomeAccountKind | null
  onKind: (kind: WelcomeAccountKind | null) => void
  onFile: (kind: WelcomeAccountKind, file: File) => void
  onBalance: (kind: WelcomeAccountKind) => void
  onBack: () => void
}) {
  const picker = useStatementPicker((file) => kind && onFile(kind, file))
  const back = (
    <Button
      variant="secondary"
      ghost
      size="lg"
      fullWidth
      className="mt-auto sm:mt-0"
      onClick={kind ? () => onKind(null) : onBack}
    >
      Retour
    </Button>
  )
  if (kind) {
    return (
      <>
        <StepTitle title={WELCOME_KIND_NAMES[kind]} />
        <div className="grid gap-2">
          <Way
            icon={<FileUpIcon />}
            label="Déposer un relevé"
            color="var(--primary)"
            onSelect={picker.open}
          />
          <Way
            icon={<WalletIcon />}
            label="Taper son solde"
            color="var(--primary)"
            onSelect={() => onBalance(kind)}
          />
        </div>
        {picker.field}
        {back}
      </>
    )
  }
  return (
    <>
      <StepTitle title="Un autre compte" />
      {KIND_GROUPS.map(({ label, kinds }) => (
        <div key={label} className="space-y-1.5">
          <p className="text-muted-foreground px-1 text-sm font-semibold">
            {label}
          </p>
          <PickRows>
            {kinds.map((one) => {
              const { icon: Icon } = ACCOUNT_TYPE_ICONS[one]
              return (
                <PickRow
                  key={one}
                  label={WELCOME_KIND_NAMES[one]}
                  leading={
                    <IconDisc color="var(--primary)" tone="tint" size="md">
                      <Icon />
                    </IconDisc>
                  }
                  trailing={
                    <ChevronRightIcon
                      aria-hidden
                      className="text-muted-foreground size-4"
                    />
                  }
                  onSelect={() =>
                    kindTakesStatement(one) ? onKind(one) : onBalance(one)
                  }
                />
              )
            })}
          </PickRows>
        </div>
      ))}
      {back}
    </>
  )
}
