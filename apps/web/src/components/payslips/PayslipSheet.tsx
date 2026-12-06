import { Button, cn, Sheet, SheetContent, useIsMobile } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BuildingIcon,
  CheckIcon,
  ChevronDownIcon,
  FileTextIcon,
  HeartPulseIcon,
  LandmarkIcon,
  Link2Icon,
  LockIcon,
  PencilIcon,
  ShieldIcon,
  SlidersHorizontalIcon,
  UtensilsIcon,
  WalletIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import type { PayslipDto, PayslipLineDto } from '#/api/types.gen'
import { ReauthSheet } from '#/components/auth/ReauthSheet'
import {
  afterVaultChanged,
  documentErrorMessage,
  documentFileUrl,
  documentKeys,
  documentsQuery,
  unlockVault,
  vaultQuery,
} from '#/components/documents/queries'
import { useAuth } from '#/lib/auth-context'
import { needsReauth } from '#/lib/reauth'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_SCREEN,
  SheetScroll,
} from '#/components/sheets/form-sheet'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { cascadeOf, formatRate } from './payslip-cascade'
import { filePayslipPdf, payslipDocumentOf } from './payslip-vault'
import type { CascadeGroup } from './payslip-cascade'
import {
  afterPayslipsChanged,
  payslipErrorMessage,
  payslipPdfErrorMessage,
  readPayslipPdf,
  updatePayslip,
} from './queries'

const monthYear = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

/** `2026-11` → « Novembre 2026 ». */
export function monthTitle(month: string): string {
  const [year, number] = month.split('-').map(Number)
  const text = monthYear.format(new Date(Date.UTC(year, number - 1, 1)))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The colours of the cascade, the month's bar and its legend. */
export const PAY_COLOURS = {
  gross: 'var(--chart-target)',
  contributions: 'var(--chart-1)',
  mutual: 'var(--chart-5)',
  resto: 'var(--chart-2)',
  adjustments: 'var(--chart-7)',
  tax: 'var(--warning)',
  paid: 'var(--chart-income)',
} as const

/**
 * A payslip opened (#842, the owner's « A · Cascade »): from the gross down
 * to the net paid, one step per thing taken, each with its share of the
 * gross; the contributions open on their families and each family on its
 * printed lines; what the employer pays on top below. ✎ changes the
 * figures; a payslip typed by hand offers to read its PDF for the detail.
 */
export function PayslipSheet({
  payslip,
  onClose,
  onEdit,
}: {
  /** The payslip shown; `null` when closed. */
  payslip: PayslipDto | null
  onClose: () => void
  onEdit: (payslip: PayslipDto) => void
}) {
  const isMobile = useIsMobile()
  // Kept while the sheet animates out.
  const [shown, setShown] = useState<PayslipDto | null>(payslip)
  useEffect(() => {
    if (payslip) setShown(payslip)
  }, [payslip])

  return (
    <Sheet
      open={payslip !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <SheetContent
        side={editorSide(isMobile)}
        className={cn(
          'gap-0',
          isMobile ? FORM_SHEET_SCREEN : 'overflow-y-auto',
        )}
      >
        {shown && (
          <>
            <EditorHeader
              title={monthTitle(shown.payMonth)}
              action={{
                label: 'Modifier',
                icon: <PencilIcon aria-hidden />,
                variant: 'secondary',
                onClick: () => onEdit(shown),
              }}
            />
            <SheetScroll className="space-y-4 px-4 pb-6">
              <Body payslip={shown} />
            </SheetScroll>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function Body({ payslip }: { payslip: PayslipDto }) {
  const c = cascadeOf(payslip)
  const [open, setOpen] = useState<string | null>(null)
  const toggle = (key: string) => setOpen((now) => (now === key ? null : key))
  return (
    <>
      <section
        aria-label="Du brut au net payé"
        className="glass-card rounded-card @container space-y-4 p-3"
      >
        <Step
          icon={<WalletIcon />}
          colour={PAY_COLOURS.gross}
          name="Brut"
          cents={c.gross}
          gross={c.gross}
        />
        <Step
          icon={<ShieldIcon />}
          colour={PAY_COLOURS.contributions}
          name="Cotisations"
          cents={c.contributions}
          gross={c.gross}
          takes
          open={c.groups.length > 0 ? open === 'contributions' : undefined}
          onToggle={() => toggle('contributions')}
        >
          <Groups groups={c.groups} side="employee" />
        </Step>
        {c.mutual !== 0 && (
          <Step
            icon={<HeartPulseIcon />}
            colour={PAY_COLOURS.mutual}
            name="Mutuelle"
            cents={c.mutual}
            gross={c.gross}
            takes
          />
        )}
        {c.mealVouchers !== 0 && (
          <Step
            icon={<UtensilsIcon />}
            colour={PAY_COLOURS.resto}
            name="Titres-restaurant"
            cents={c.mealVouchers}
            gross={c.gross}
            takes
          />
        )}
        {c.adjustments !== 0 && (
          <Step
            icon={<SlidersHorizontalIcon />}
            colour={PAY_COLOURS.adjustments}
            name="Autres"
            cents={c.adjustments}
            gross={c.gross}
            takes
          />
        )}
        <Step
          icon={<LandmarkIcon />}
          colour={PAY_COLOURS.tax}
          name={c.taxRate ? `Impôt · ${c.taxRate}` : 'Impôt'}
          cents={c.tax}
          gross={c.gross}
          takes
        />
        <Step
          icon={<CheckIcon />}
          colour={PAY_COLOURS.paid}
          name="Net payé"
          cents={c.paid}
          gross={c.gross}
          strong
        />
      </section>
      {c.employer !== null && (
        <section
          aria-label="Part de l’employeur"
          className="glass-card rounded-card space-y-3 p-3"
        >
          <Row
            icon={<BuildingIcon />}
            name="Employeur"
            cents={c.employer}
            open={c.employerGroups.length > 0 ? open === 'employer' : undefined}
            onToggle={() => toggle('employer')}
          />
          {open === 'employer' && (
            <Groups groups={c.employerGroups} side="employer" />
          )}
        </section>
      )}
      <BankLink payslip={payslip} />
      <PayslipPdf month={payslip.payMonth} />
      {!c.detailed && <ReadDetail payslip={payslip} />}
    </>
  )
}

function Disc({ colour, children }: { colour?: string; children: ReactNode }) {
  return (
    <span
      aria-hidden
      style={colour ? { background: colour } : undefined}
      className={cn(
        'grid size-8 shrink-0 place-items-center rounded-full [&_svg]:size-4',
        colour ? 'text-white' : 'bg-muted text-muted-foreground',
      )}
    >
      {children}
    </span>
  )
}

/** A step of the cascade: its disc, name, amount and share of the gross. */
function Step({
  icon,
  colour,
  name,
  cents,
  gross,
  takes,
  strong,
  open,
  onToggle,
  children,
}: {
  icon: ReactNode
  colour: string
  name: string
  cents: number
  gross: number
  /** Taken from the pay: shown « − ». */
  takes?: boolean
  strong?: boolean
  /** Undefined: nothing to open. */
  open?: boolean
  onToggle?: () => void
  children?: ReactNode
}) {
  const share = Math.min(1, Math.max(0, Math.abs(cents) / Math.max(1, gross)))
  const amount = `${takes && cents > 0 ? '− ' : ''}${formatWholeEuros(cents)}`
  const head = (
    <>
      <Disc colour={colour}>{icon}</Disc>
      <span className="cap-trim-truncate min-w-0 flex-1 font-medium">
        {name}
      </span>
      <Amount strong={strong} className="@max-[300px]:hidden">
        {amount}
      </Amount>
      {open !== undefined && (
        <ChevronDownIcon
          aria-hidden
          className={cn(
            'text-muted-foreground size-4 shrink-0 transition-transform',
            open && 'rotate-180',
          )}
        />
      )}
    </>
  )
  return (
    <div className="space-y-1.5">
      {open === undefined ? (
        <div className="flex min-h-8 items-center gap-3">{head}</div>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="touch-hitbox relative flex min-h-8 w-full items-center gap-3 text-left outline-none"
        >
          {head}
        </button>
      )}
      {/* A narrow card puts the amount after the bar (#842, 320px). */}
      <div className="ml-11 flex items-center gap-2.5">
        <div
          aria-hidden
          className="bg-muted/60 h-2 min-w-0 flex-1 overflow-hidden rounded-full"
        >
          <div
            className="h-full rounded-full"
            style={{ width: `${share * 100}%`, background: colour }}
          />
        </div>
        <Amount strong={strong} className="@min-[300px]:hidden">
          {amount}
        </Amount>
      </div>
      {open && children}
    </div>
  )
}

function Amount({
  strong,
  className,
  children,
}: {
  strong?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'font-semibold whitespace-nowrap tabular-nums',
        strong && 'text-chart-delta-good',
        className,
      )}
    >
      {children}
    </span>
  )
}

/** A row with a grey disc that opens (the employer's part). */
function Row({
  icon,
  name,
  cents,
  open,
  onToggle,
}: {
  icon: ReactNode
  name: string
  cents: number
  open?: boolean
  onToggle: () => void
}) {
  const head = (
    <>
      <Disc>{icon}</Disc>
      <span className="cap-trim-truncate min-w-0 flex-1 font-medium">
        {name}
      </span>
      <span className="font-semibold whitespace-nowrap tabular-nums">
        + {formatWholeEuros(cents)}
      </span>
      {open !== undefined && (
        <ChevronDownIcon
          aria-hidden
          className={cn(
            'text-muted-foreground size-4 shrink-0 transition-transform',
            open && 'rotate-180',
          )}
        />
      )}
    </>
  )
  return open === undefined ? (
    <div className="flex min-h-9 items-center gap-3">{head}</div>
  ) : (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="touch-hitbox relative flex min-h-9 w-full items-center gap-3 text-left outline-none"
    >
      {head}
    </button>
  )
}

/** The families of a step, each opening on its printed lines. */
function Groups({
  groups,
  side,
}: {
  groups: CascadeGroup[]
  side: 'employee' | 'employer'
}) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <ul className="bg-muted/40 rounded-control space-y-0.5 p-2 text-sm">
      {groups.map((group) => (
        <li key={group.group}>
          <button
            type="button"
            aria-expanded={open === group.group}
            onClick={() =>
              setOpen((now) => (now === group.group ? null : group.group))
            }
            className="touch-hitbox relative flex min-h-8 w-full items-center gap-2 rounded-[0.6rem] px-1.5 text-left outline-none"
          >
            <span className="cap-trim-truncate min-w-0 flex-1">
              {group.name}
            </span>
            <span className="whitespace-nowrap tabular-nums">
              {formatWholeEuros(group.cents)}
            </span>
            <ChevronDownIcon
              aria-hidden
              className={cn(
                'text-muted-foreground size-3.5 shrink-0 transition-transform',
                open === group.group && 'rotate-180',
              )}
            />
          </button>
          {open === group.group && (
            <ul className="text-muted-foreground space-y-1.5 px-1.5 pt-1 pb-2 text-xs">
              {group.lines.map((line, i) => (
                <LineRow key={i} line={line} side={side} />
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  )
}

function LineRow({
  line,
  side,
}: {
  line: PayslipLineDto
  side: 'employee' | 'employer'
}) {
  const cents =
    side === 'employee' ? -(line.employeeCents ?? 0) : (line.employerCents ?? 0)
  const rate = side === 'employee' ? line.employeeRate : line.employerRate
  return (
    <li className="flex items-baseline gap-2">
      <span className="min-w-0 flex-1">
        {line.label}
        {rate && line.group !== 'meal_vouchers' && (
          <span className="whitespace-nowrap"> · {formatRate(rate)}</span>
        )}
      </span>
      <span className="whitespace-nowrap tabular-nums">
        {formatCents(cents)}
      </span>
    </li>
  )
}

/** Linked: the day it reached the bank; a row proposed: « Relier ». */
function BankLink({ payslip }: { payslip: PayslipDto }) {
  const queryClient = useQueryClient()
  const proposed = payslip.proposedTransaction
  const link = useMutation({
    mutationFn: () =>
      updatePayslip(payslip.id, { transactionId: proposed!.id }),
    onSuccess: async () => {
      await afterPayslipsChanged(queryClient)
      toast.success('Virement relié')
    },
    onError: (e) => toast.error(payslipErrorMessage(e)),
  })
  if (payslip.transaction) {
    return (
      <p className="text-muted-foreground flex items-center justify-center gap-2 text-sm">
        <Link2Icon aria-hidden className="text-chart-income size-4" />
        Reçu le {formatShortDay(payslip.transaction.bookingDate)}
      </p>
    )
  }
  if (proposed) {
    return (
      <Button
        variant="warning"
        outline
        fullWidth
        iconStart={<Link2Icon />}
        loading={link.isPending}
        onClick={() => link.mutate()}
      >
        Relier au virement du {formatShortDay(proposed.bookingDate)}
      </Button>
    )
  }
  return null
}

/** A payslip typed by hand: its PDF gives the detail, the figures stay. */
function ReadDetail({ payslip }: { payslip: PayslipDto }) {
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const read = useMutation({
    mutationFn: async (file: File) => {
      const { payslip: reading } = await readPayslipPdf(file)
      if (reading.payMonth !== payslip.payMonth) {
        throw new OtherMonth()
      }
      const updated = await updatePayslip(payslip.id, {
        lines: reading.lines ?? [],
        incomeTaxRate: reading.incomeTaxRate ?? null,
        employerChargesCents: reading.employerChargesCents ?? null,
        employerCostCents: reading.employerCostCents ?? null,
      })
      // Kept in the vault too, best effort: the detail is saved anyway.
      await filePayslipPdf(file, payslip.payMonth).catch(() => undefined)
      return updated
    },
    onSuccess: async () => {
      await Promise.all([
        afterPayslipsChanged(queryClient),
        queryClient.invalidateQueries({ queryKey: documentKeys.vault }),
      ])
      toast.success('Fiche détaillée')
    },
    onError: (e) =>
      toast.error(
        e instanceof OtherMonth
          ? 'Ce PDF est la fiche d’un autre mois.'
          : payslipPdfErrorMessage(e),
      ),
  })
  return (
    <>
      <Button
        variant="secondary"
        outline
        fullWidth
        iconStart={<FileTextIcon />}
        loading={read.isPending}
        onClick={() => input.current?.click()}
      >
        Détailler avec le PDF
      </Button>
      <input
        ref={input}
        type="file"
        accept=".pdf,application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) read.mutate(file)
        }}
      />
    </>
  )
}

class OtherMonth extends Error {}

/**
 * The month's PDF from the vault (#842, #789): « Voir le PDF » opens it once
 * the vault is open; closed, the same button opens it (Face ID or the
 * password again, then 5 minutes). Nothing when the vault holds no PDF of
 * that month.
 */
function PayslipPdf({ month }: { month: string }) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const vault = useQuery(vaultQuery)
  const open = vault.data?.open === true
  const documents = useQuery({ ...documentsQuery, enabled: open })
  const [reauthOpen, setReauthOpen] = useState(false)
  const unlock = useMutation({
    mutationFn: unlockVault,
    onSuccess: () => afterVaultChanged(queryClient),
    onError: (error) => {
      if (needsReauth(error)) setReauthOpen(true)
      else toast.error(documentErrorMessage(error))
    },
  })
  if (!vault.data || vault.data.count === 0) return null
  if (open) {
    const document = documents.data
      ? payslipDocumentOf(documents.data, month)
      : undefined
    if (!document) return null
    return (
      <Button asChild variant="secondary" outline fullWidth>
        <a href={documentFileUrl(document.id)} target="_blank" rel="noopener">
          <FileTextIcon aria-hidden />
          Voir le PDF
        </a>
      </Button>
    )
  }
  return (
    <>
      <Button
        variant="secondary"
        outline
        fullWidth
        iconStart={<LockIcon />}
        loading={unlock.isPending}
        onClick={() => unlock.mutate()}
      >
        Voir le PDF
      </Button>
      <ReauthSheet
        open={reauthOpen}
        onOpenChange={setReauthOpen}
        email={user?.email ?? ''}
        purpose="ouvrir le coffre"
        continueLabel="Ouvrir le coffre"
        continueDescription="Le coffre s’ouvre 5 minutes."
        onContinue={() => {
          setReauthOpen(false)
          unlock.mutate()
        }}
      />
    </>
  )
}
