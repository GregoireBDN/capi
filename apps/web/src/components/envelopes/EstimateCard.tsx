import { Card, CardContent, CardHeader, CardTitle } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { MinusIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type {
  EnvelopeDetailDto,
  EnvelopeEstimateDto,
  EstimateLineInputDto,
} from '#/api/types.gen'
import { categoryIconComponent } from '#/components/categories/category-icons'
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
const LINE_STEP_CENTS = 1_000
const MARGIN_STEP_BP = 500
const MARGIN_MAX_BP = 5_000
/** Taps are saved together once they stop. */
const SAVE_DELAY_MS = 600

export interface EstimateDraft {
  lines: EstimateLineInputDto[]
  marginBp: number | null
}

export function draftOf(estimate: EnvelopeEstimateDto | null): EstimateDraft {
  return {
    lines: (estimate?.lines ?? []).map(({ label, icon, amountCents }) => ({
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

/**
 * « Estimation » (#940, the owner's « A · Lignes à barres »): a row per cost
 * line (its icon, name, amount and a bar against the largest), the margin
 * hatched last and « + Une ligne ». A tap opens − / + by 10 € and the pencil;
 * the target is the lines plus the margin (the database keeps it so).
 */
export function EstimateCard({
  envelope,
  onEditLine,
}: {
  envelope: EnvelopeDetailDto & { estimate: EnvelopeEstimateDto }
  /** Opens the line's sheet; null = a new line. */
  onEditLine: (index: number | null) => void
}) {
  const save = useSaveEstimate(envelope)
  const [draft, setDraft] = useState(() => draftOf(envelope.estimate))
  const [open, setOpen] = useState<number | 'margin' | null>(null)
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null)

  // The server's estimate wins once nothing is waiting to be saved.
  useEffect(() => {
    if (pending.current === null) setDraft(draftOf(envelope.estimate))
  }, [envelope.estimate])
  useEffect(
    () => () => {
      if (pending.current !== null) clearTimeout(pending.current)
    },
    [],
  )

  function change(next: EstimateDraft) {
    setDraft(next)
    if (pending.current !== null) clearTimeout(pending.current)
    pending.current = setTimeout(() => {
      pending.current = null
      save.mutate(next)
    }, SAVE_DELAY_MS)
  }

  function stepLine(index: number, delta: number) {
    change({
      ...draft,
      lines: draft.lines.map((line, i) =>
        i === index
          ? {
              ...line,
              amountCents: Math.max(LINE_STEP_CENTS, line.amountCents + delta),
            }
          : line,
      ),
    })
  }

  function stepMargin(delta: number) {
    const next = Math.min(
      MARGIN_MAX_BP,
      Math.max(0, (draft.marginBp ?? 0) + delta),
    )
    change({ ...draft, marginBp: next === 0 ? null : next })
  }

  const margin = marginCents(draft)
  const max = Math.max(1, ...draft.lines.map((l) => l.amountCents))
  const marginPercent = Math.round((draft.marginBp ?? 0) / 100)

  return (
    <Card className="@3xl:col-span-2">
      <CardHeader>
        <CardTitle>Estimation</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="space-y-3">
          {draft.lines.map((line, index) => {
            const color = lineColor(index)
            const Icon = categoryIconComponent(line.icon ?? null)
            const opened = open === index
            return (
              <li
                key={index}
                className={cn(
                  'rounded-xl',
                  opened && 'glass-bar -mx-2 px-2 py-2',
                )}
              >
                <button
                  type="button"
                  aria-expanded={opened}
                  onClick={() => setOpen(opened ? null : index)}
                  className="focus-visible:ring-ring flex w-full items-center gap-3 rounded-xl text-left outline-none focus-visible:ring-2"
                >
                  <span
                    aria-hidden
                    className="grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-4"
                    style={{
                      color,
                      backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`,
                    }}
                  >
                    <Icon />
                  </span>
                  <span className="min-w-0 flex-1 space-y-1.5">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-medium">{line.label}</span>
                      <span className="font-semibold whitespace-nowrap tabular-nums">
                        {formatWholeEuros(line.amountCents)}
                      </span>
                    </span>
                    <Bar ratio={line.amountCents / max} color={color} />
                  </span>
                </button>
                {opened && (
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <RoundKey
                      label="Modifier"
                      tone="plain"
                      color={color}
                      onClick={() => onEditLine(index)}
                    >
                      <PencilIcon />
                    </RoundKey>
                    <span className="flex-1" />
                    <RoundKey
                      label="− 10 €"
                      tone="light"
                      color={color}
                      disabled={line.amountCents <= LINE_STEP_CENTS}
                      onClick={() => stepLine(index, -LINE_STEP_CENTS)}
                    >
                      <MinusIcon />
                    </RoundKey>
                    <RoundKey
                      label="+ 10 €"
                      tone="filled"
                      color={color}
                      onClick={() => stepLine(index, LINE_STEP_CENTS)}
                    >
                      <PlusIcon />
                    </RoundKey>
                  </div>
                )}
              </li>
            )
          })}
          <li
            className={cn(
              'rounded-xl',
              open === 'margin' && 'glass-bar -mx-2 px-2 py-2',
            )}
          >
            <button
              type="button"
              aria-expanded={open === 'margin'}
              onClick={() => setOpen(open === 'margin' ? null : 'margin')}
              className="focus-visible:ring-ring flex w-full items-center gap-3 rounded-xl text-left outline-none focus-visible:ring-2"
            >
              <span
                aria-hidden
                className="size-9 shrink-0 rounded-full"
                style={{ background: HATCHED }}
              />
              <span className="min-w-0 flex-1 space-y-1.5">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-muted-foreground">
                    {marginPercent > 0 ? `Marge ${marginPercent} %` : 'Marge'}
                  </span>
                  <span className="font-semibold whitespace-nowrap tabular-nums">
                    {formatWholeEuros(margin)}
                  </span>
                </span>
                <Bar ratio={margin / max} hatched />
              </span>
            </button>
            {open === 'margin' && (
              <div className="flex justify-end gap-2 pt-2">
                <RoundKey
                  label="− 5 %"
                  tone="light"
                  color="var(--muted-foreground)"
                  disabled={(draft.marginBp ?? 0) <= 0}
                  onClick={() => stepMargin(-MARGIN_STEP_BP)}
                >
                  <MinusIcon />
                </RoundKey>
                <RoundKey
                  label="+ 5 %"
                  tone="filled"
                  color="var(--muted-foreground)"
                  disabled={(draft.marginBp ?? 0) >= MARGIN_MAX_BP}
                  onClick={() => stepMargin(MARGIN_STEP_BP)}
                >
                  <PlusIcon />
                </RoundKey>
              </div>
            )}
          </li>
        </ul>
        <button
          type="button"
          onClick={() => onEditLine(null)}
          className="text-primary focus-visible:ring-ring flex min-h-11 items-center gap-2 rounded-xl text-sm font-medium outline-none focus-visible:ring-2"
        >
          <span className="bg-primary/10 grid size-9 place-items-center rounded-full">
            <PlusIcon className="size-4" />
          </span>
          Une ligne
        </button>
      </CardContent>
    </Card>
  )
}

function Bar({
  ratio,
  color,
  hatched = false,
}: {
  ratio: number
  color?: string
  hatched?: boolean
}) {
  const width = `${Math.min(Math.max(ratio, 0), 1) * 100}%`
  if (hatched) {
    return (
      <span
        aria-hidden
        className="block h-1.5 rounded-full"
        style={{ width, background: HATCHED }}
      />
    )
  }
  return (
    <span
      aria-hidden
      className="bg-muted block h-1.5 overflow-hidden rounded-full"
    >
      <span
        className="block h-full rounded-full"
        style={{ width, background: color }}
      />
    </span>
  )
}

/** A round 44px key: filled (+), light (−) or plain (pencil). */
function RoundKey({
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
