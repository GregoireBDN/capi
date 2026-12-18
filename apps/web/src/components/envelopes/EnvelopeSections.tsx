import { Card } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { LandmarkIcon, MinusIcon, PlusIcon } from 'lucide-react'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { CategoryAvatar } from '#/components/categories'
import { SectionTitle } from '#/components/shared'
import { formatShortMonth } from '#/lib/calendar'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { categoriesQuery } from '#/lib/queries'
import type { AddOrWithdraw } from './AddWithdrawSheet'
import { EnvelopeBar } from './EnvelopeAvatar'

/**
 * Its target and its one account on one short line under the big figure
 * (E, #1095: one line under the figure, then its bar).
 */
export function TargetLine({ envelope }: { envelope: EnvelopeDetailDto }) {
  const target = envelope.targetCents
  const account =
    envelope.accounts.length === 1 ? envelope.accounts[0].accountName : null
  if (target === null && account === null) return null
  return (
    <p className="text-muted-foreground -mt-2 flex min-w-0 items-center gap-1.5 text-sm whitespace-nowrap">
      {target !== null && <span>sur {formatWholeEuros(target)}</span>}
      {target !== null && account !== null && <span aria-hidden>·</span>}
      {account !== null && (
        <span className="flex min-w-0 items-center gap-1">
          <LandmarkIcon aria-hidden className="size-[0.8rem] shrink-0" />
          <span className="sr-only">Sur </span>
          <span className="truncate">{account}</span>
        </span>
      )}
    </p>
  )
}

/** « Par compte »: the split by account, a bar and a line each. */
export function AccountsSection({
  envelope,
  colors,
}: {
  envelope: EnvelopeDetailDto
  colors: Map<string, string>
}) {
  return (
    <section aria-labelledby="envelope-accounts" className="space-y-1.5">
      <SectionTitle id="envelope-accounts" title="Par compte" />
      <Card className="gap-3 p-4">
        <EnvelopeBar
          segments={envelope.accounts.map((a) => ({
            id: a.accountId,
            label: a.accountName,
            cents: a.amountCents,
            color: colors.get(a.accountId)!,
          }))}
        />
        <ul className="space-y-2 text-sm">
          {envelope.accounts.map((a) => (
            <li key={a.accountId} className="flex items-center gap-2.5">
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: colors.get(a.accountId) }}
              />
              <span className="min-w-0 flex-1 truncate">{a.accountName}</span>
              <span className="font-semibold whitespace-nowrap tabular-nums">
                {formatCents(a.amountCents)}
              </span>
              {envelope.totalCents > 0 && (
                <span className="text-muted-foreground w-10 text-right text-xs tabular-nums">
                  {Math.round((a.amountCents / envelope.totalCents) * 100)} %
                </span>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}

/**
 * « Évolution »: a bar per month end on the page, no card (the owner,
 * #1095, after the mockup): rounded bars in the envelope's colour, stacked
 * by account when it has several; an empty month a faint stub.
 */
export function EvolutionCard({
  envelope,
  colors,
  color,
}: {
  envelope: EnvelopeDetailDto
  colors: Map<string, string>
  /** The envelope's colour, for an envelope on one account. */
  color: string
}) {
  const months = envelope.history
  const max = Math.max(1, ...months.map((m) => m.totalCents))
  const single = envelope.accounts.length <= 1
  return (
    <section aria-labelledby="envelope-history" className="space-y-1.5">
      <SectionTitle
        id="envelope-history"
        title="Évolution"
        end={
          <span className="text-muted-foreground text-sm font-semibold tabular-nums">
            {formatWholeEuros(envelope.totalCents)}
          </span>
        }
      />
      <div className="px-1 pt-1">
        <div
          role="img"
          aria-label={months
            .map(
              (m) =>
                `${formatShortMonth(m.month)} ${formatWholeEuros(m.totalCents)}`,
            )
            .join(', ')}
          className="flex h-28 items-end gap-1.5"
        >
          {months.map((m) => {
            const share = Math.max(0, m.totalCents) / max
            return (
              <div
                key={m.month}
                className="flex h-full min-w-0 flex-1 flex-col justify-end"
              >
                {share === 0 ? (
                  <span
                    className="h-1 rounded-full opacity-25"
                    style={{ background: color }}
                  />
                ) : (
                  <div
                    className="flex min-h-1 flex-col-reverse overflow-hidden rounded-md"
                    style={{ height: `${share * 100}%` }}
                  >
                    {m.accounts
                      .filter((a) => a.amountCents > 0)
                      .map((a) => (
                        <span
                          key={a.accountId}
                          style={{
                            flexGrow: a.amountCents,
                            flexBasis: 0,
                            background: single
                              ? color
                              : (colors.get(a.accountId) ??
                                'var(--chart-other)'),
                          }}
                        />
                      ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <div className="text-muted-foreground mt-1.5 flex justify-between text-xs">
          <span>{months[0] ? formatShortMonth(months[0].month) : ''}</span>
          <span>
            {months.at(-1) ? formatShortMonth(months.at(-1)!.month) : ''}
          </span>
        </div>
      </div>
    </section>
  )
}

/** « Paie pour »: its categories, or a line saying it is done by hand. */
export function PaysForCard({ envelope }: { envelope: EnvelopeDetailDto }) {
  const categories = useQuery(categoriesQuery)
  const named = envelope.categoryIds.flatMap((id) => {
    const found = (categories.data ?? []).find((c) => c.id === id)
    return found ? [found] : []
  })
  return (
    <section aria-labelledby="envelope-pays-for" className="space-y-1.5">
      <SectionTitle id="envelope-pays-for" title="Paie pour" />
      <Card className="p-4">
        {named.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Attachez ses dépenses depuis l’opération.
          </p>
        ) : (
          <ul className="space-y-2 text-sm">
            {named.map((category) => (
              <li key={category.id} className="flex items-center gap-2.5">
                <CategoryAvatar category={category} />
                {category.name}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  )
}

/**
 * « Ajouter » and « Retirer » as two wide pills (the owner, #1095: « il
 * manque un peu de peps »): add solid in the envelope's colour, withdraw
 * in its tint.
 */
export function MoveButtons({
  color,
  canWithdraw,
  onMove,
}: {
  color: string
  canWithdraw: boolean
  onMove: (mode: AddOrWithdraw) => void
}) {
  return (
    <div className="flex gap-2.5 pt-1">
      {(
        [
          ['add', 'Ajouter', <PlusIcon key="i" />],
          ['withdraw', 'Retirer', <MinusIcon key="i" />],
        ] as const
      ).map(([mode, label, icon]) => (
        <button
          key={mode}
          type="button"
          disabled={mode === 'withdraw' && !canWithdraw}
          onClick={() => onMove(mode)}
          className="focus-visible:ring-ring flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl font-bold outline-none transition-transform duration-150 ease-out focus-visible:ring-2 active:scale-[0.97] disabled:opacity-40 motion-reduce:transition-none [&_svg]:size-5"
          style={
            mode === 'add'
              ? {
                  background: color,
                  color: 'white',
                  boxShadow: `0 10px 22px -14px ${color}`,
                }
              : {
                  background: `color-mix(in srgb, ${color} 14%, transparent)`,
                  color,
                }
          }
        >
          {icon}
          {label}
        </button>
      ))}
    </div>
  )
}
