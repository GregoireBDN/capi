import { cn } from '@capi/ui/lib/utils'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, ChevronRightIcon, PlusIcon } from 'lucide-react'
import { toast } from 'sonner'
import type {
  EnvelopeDetailDto,
  EnvelopeEstimateDto,
  EstimateLineInputDto,
} from '#/api/types.gen'
import { categoryIconComponent } from '#/components/categories'
import { formatWholeEuros } from '#/lib/money'
import { HATCHED } from './EnvelopeAvatar'
import {
  afterEnvelopesChanged,
  envelopeErrorMessage,
  envelopeKeys,
  setEnvelopeEstimate,
} from './queries'

/** A line's colour, in its order (#940). */
export const LINE_COLORS = [
  'var(--chart-1)',
  'var(--chart-7)',
  'var(--chart-4)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-6)',
  'var(--chart-5)',
  'var(--chart-other)',
]
export const lineColor = (index: number) =>
  LINE_COLORS[index % LINE_COLORS.length]

/** A tap on − / + moves a line by 10 €; the margin by 5 %. */
export const LINE_STEP_CENTS = 1_000
export const MARGIN_STEP_BP = 500
export const MARGIN_MAX_BP = 5_000

export interface EstimateDraft {
  lines: EstimateLineInputDto[]
  marginBp: number | null
}

export function draftOf(estimate: EnvelopeEstimateDto | null): EstimateDraft {
  return {
    lines: (estimate?.lines ?? []).map(({ id, label, icon, amountCents }) => ({
      id,
      label,
      icon,
      amountCents,
    })),
    marginBp: estimate?.marginBp ?? null,
  }
}

/** The margin in cents, rounded like the database (half away from zero). */
export function marginCents(draft: EstimateDraft): number {
  const sum = draft.lines.reduce((s, l) => s + l.amountCents, 0)
  return Math.round((sum * (draft.marginBp ?? 0)) / 10_000)
}

/** Saves an envelope's whole estimate, showing it at once. */
export function useSaveEstimate(envelope: EnvelopeDetailDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (draft: EstimateDraft) =>
      setEnvelopeEstimate(envelope.id, {
        lines: draft.lines,
        marginBp: draft.lines.length > 0 ? draft.marginBp : null,
      }),
    onSuccess: async (detail) => {
      queryClient.setQueryData(envelopeKeys.detail(envelope.id), detail)
      await afterEnvelopesChanged(queryClient)
    },
    onError: (e) => toast.error(envelopeErrorMessage(e)),
  })
}

/** Lines from the largest amount down, each keeping its colour (#940). */
export function linesByAmount(estimate: EnvelopeEstimateDto) {
  return estimate.lines
    .map((line, index) => ({ line, index }))
    .sort(
      (a, b) => b.line.amountCents - a.line.amountCents || a.index - b.index,
    )
}

/**
 * « Estimation » (the owner's « B · Cartes teintées », after #940): each line
 * its own white card, largest first, tinted from the left as far as what is
 * already paid for it (« ✓ 141 € payés »); the margin hatched last, then
 * « + Une ligne ». A card opens its sheet (name, amount, icon, what was paid).
 * The bars against the largest line read as nothing (the owner, 11 Dec).
 */
export function EstimateCard({
  envelope,
  onEditLine,
  onEditMargin,
}: {
  envelope: EnvelopeDetailDto & { estimate: EnvelopeEstimateDto }
  /** Opens the line's sheet by its stored index; null = a new line. */
  onEditLine: (index: number | null) => void
  onEditMargin: () => void
}) {
  const { estimate } = envelope
  const marginPercent = (estimate.marginBp ?? 0) / 100

  return (
    <section
      aria-labelledby="estimate-title"
      className="min-w-0 @3xl:col-span-2"
    >
      <h2 id="estimate-title" className="mb-2 px-1 text-lg font-semibold">
        Estimation
      </h2>
      <ul className="space-y-2.5">
        {linesByAmount(estimate).map(({ line, index }) => {
          const color = lineColor(index)
          const Icon = categoryIconComponent(line.icon)
          const paid = Math.min(
            Math.max(line.paidCents / line.amountCents, 0),
            1,
          )
          return (
            <li key={line.id}>
              <LineCard
                label={`${line.label}, ${formatWholeEuros(line.amountCents)}${line.paidCents > 0 ? `, ${formatWholeEuros(line.paidCents)} payés` : ''} : ouvrir`}
                onClick={() => onEditLine(index)}
                fill={paid > 0 ? { ratio: paid, color } : null}
                disc={
                  <span
                    aria-hidden
                    className="relative grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-4"
                    style={{
                      color,
                      backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`,
                    }}
                  >
                    <Icon />
                  </span>
                }
                name={
                  <span className="truncate font-medium">{line.label}</span>
                }
                amount={line.amountCents}
                paid={line.paidCents}
              />
            </li>
          )
        })}
        <li>
          <LineCard
            label={`Marge, ${formatWholeEuros(estimate.marginCents)} : modifier`}
            onClick={onEditMargin}
            fill={null}
            disc={
              <span
                aria-hidden
                className="relative size-9 shrink-0 rounded-full"
                style={{ background: HATCHED }}
              />
            }
            name={
              <span className="text-muted-foreground truncate">
                {marginPercent > 0 ? `Marge ${marginPercent} %` : 'Marge'}
              </span>
            }
            amount={estimate.marginCents}
            paid={0}
          />
        </li>
      </ul>
      <button
        type="button"
        onClick={() => onEditLine(null)}
        className="text-primary focus-visible:ring-ring mt-1 flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm font-medium outline-none focus-visible:ring-2"
      >
        <span className="bg-primary/10 grid size-9 place-items-center rounded-full">
          <PlusIcon className="size-4" />
        </span>
        Une ligne
      </button>
    </section>
  )
}

/**
 * A line as a white card (`glass-card`), tinted flat from the left as far as
 * what is paid: its disc, name, amount, « ✓ X € payés » and a chevron.
 */
function LineCard({
  label,
  onClick,
  fill,
  disc,
  name,
  amount,
  paid,
}: {
  label: string
  onClick: () => void
  fill: { ratio: number; color: string } | null
  disc: React.ReactNode
  name: React.ReactNode
  amount: number
  paid: number
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="glass-card focus-visible:ring-ring/50 relative isolate flex min-h-14 w-full items-center gap-3 overflow-hidden rounded-2xl px-3 py-2.5 text-left outline-none focus-visible:ring-[3px]"
    >
      {fill && (
        <span
          aria-hidden
          className="flat-fill absolute inset-y-0 left-0 block"
          style={{
            width: `${fill.ratio * 100}%`,
            ['--fill' as string]: fill.color,
          }}
        />
      )}
      {disc}
      <span className="relative min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          {name}
          <span className="font-semibold whitespace-nowrap tabular-nums">
            {formatWholeEuros(amount)}
          </span>
        </span>
        {paid > 0 && (
          <span className="text-chart-delta-good mt-0.5 flex items-center gap-1 text-xs font-semibold tabular-nums">
            <CheckIcon aria-hidden className="size-3.5" strokeWidth={3} />
            {formatWholeEuros(paid)} payés
          </span>
        )}
      </span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground relative size-4 shrink-0"
      />
    </button>
  )
}

/** A round 44px key: filled (+), light (−) or plain (pencil). */
export function RoundKey({
  label,
  tone,
  color,
  disabled,
  onClick,
  children,
}: {
  label: string
  tone: 'filled' | 'light' | 'plain'
  color: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'focus-visible:ring-ring grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 disabled:opacity-40 [&_svg]:size-5',
        tone === 'plain' && 'text-muted-foreground [&_svg]:size-4',
      )}
      style={
        tone === 'plain'
          ? undefined
          : {
              background:
                tone === 'filled'
                  ? color
                  : `color-mix(in srgb, ${color} 14%, transparent)`,
              color: tone === 'filled' ? 'white' : color,
            }
      }
    >
      {children}
    </button>
  )
}
