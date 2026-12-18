import { AnswerFigure, Badge, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { ListPlusIcon, MinusIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { PageHeader } from '#/components/app-shell'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { EnvelopeAvatar } from './EnvelopeAvatar'
import { EnvelopeEditor } from './EnvelopeEditor'
import {
  AccountsSection,
  EvolutionCard,
  PaysForCard,
  TargetLine,
} from './EnvelopeSections'
import { EstimateCard } from './EstimateCard'
import { EstimateLineSheet, EstimateMarginSheet } from './EstimateLineSheet'
import { EnvelopeProgress, heroCents } from './EstimateProgress'
import { dueText, envelopeColor, planText } from './format'
import { AddWithdrawSheet } from './AddWithdrawSheet'
import type { AddOrWithdraw } from './AddWithdrawSheet'
import { envelopeErrorMessage, envelopeQuery } from './queries'

const BACK = { label: 'Réserves', to: ROUTES.reserves } as const

/** Account colours, in the order the envelope lists them. */
const ACCOUNT_COLORS = [
  'var(--chart-1)',
  'var(--chart-3)',
  'var(--chart-7)',
  'var(--chart-4)',
  'var(--chart-2)',
  'var(--chart-6)',
]

/**
 * An envelope's page (#428, « A. Jauge »): the total over its target with
 * a gauge in its colour and what it takes per month, « Ajouter », « Retirer » and
 * « Modifier »; then « Par compte », « Évolution » and « Paie pour », each
 * titled on the page above its card, in one column (E, #1095).
 */
export function EnvelopePage({ envelopeId }: { envelopeId: string }) {
  const detail = useQuery(envelopeQuery(envelopeId))
  const [moving, setMoving] = useState<AddOrWithdraw | null>(null)
  const [editing, setEditing] = useState(false)
  /** The estimate line being edited: an index, 'new', or none (#940). */
  const [line, setLine] = useState<number | 'new' | null>(null)
  const [editingMargin, setEditingMargin] = useState(false)

  if (detail.isPending) {
    return (
      <div className="@container space-y-6">
        <PageHeader title="…" back={BACK} />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    )
  }
  if (detail.isError) {
    return (
      <div className="@container space-y-6">
        <PageHeader title="Enveloppe" back={BACK} />
        <p className="text-destructive text-sm">
          {envelopeErrorMessage(detail.error)}
        </p>
      </div>
    )
  }
  const envelope = detail.data
  const color = envelopeColor(envelope)
  const accountColor = new Map(
    envelope.accounts.map((a, i) => [
      a.accountId,
      ACCOUNT_COLORS[i % ACCOUNT_COLORS.length],
    ]),
  )
  const plan = planText(envelope)

  return (
    <div className="@container space-y-6">
      <PageHeader
        title={envelope.name}
        compactTitle
        back={BACK}
        titleAddon={
          envelope.archived ? <Badge variant="secondary">Archivée</Badge> : null
        }
        description={dueText(envelope.dueDate)}
        actions={[
          {
            label: 'Modifier',
            icon: <PencilIcon />,
            onSelect: () => setEditing(true),
          },
          // A single target can be detailed line by line (#940).
          ...(envelope.estimate === null && !envelope.archived
            ? [
                {
                  label: 'Détailler le budget',
                  icon: <ListPlusIcon />,
                  onSelect: () => setLine('new'),
                },
              ]
            : []),
        ]}
      />

      {/* One column on every screen (E, #1095). */}
      <div className="space-y-6">
        {/* The top of the screen sits on the page (E, #1089). */}
        <AnswerFigure
          className="space-y-4 px-1"
          label={envelope.estimate ? 'Payé et de côté' : 'De côté'}
          value={formatWholeEuros(heroCents(envelope))}
          aside={<EnvelopeAvatar envelope={envelope} size="lg" />}
        >
          <TargetLine envelope={envelope} />
          <EnvelopeProgress envelope={envelope} color={color} />
          {plan && <p className="text-sm font-medium">{plan}</p>}
          {!envelope.archived && (
            <div className="flex justify-center gap-10 pt-1">
              {/* The owner's « A. Ronds » (#430): + filled, − light. */}
              {(
                [
                  ['add', 'Ajouter', <PlusIcon key="i" />],
                  ['withdraw', 'Retirer', <MinusIcon key="i" />],
                ] as const
              ).map(([mode, label, icon]) => (
                <button
                  key={mode}
                  type="button"
                  disabled={mode === 'withdraw' && envelope.totalCents <= 0}
                  onClick={() => setMoving(mode)}
                  className="focus-visible:ring-ring flex flex-col items-center gap-1.5 rounded-xl text-xs font-medium outline-none focus-visible:ring-2 disabled:opacity-40"
                >
                  <span
                    className="grid size-14 place-items-center rounded-full [&_svg]:size-6"
                    style={{
                      background:
                        mode === 'add'
                          ? color
                          : `color-mix(in srgb, ${color} 14%, transparent)`,
                      color: mode === 'add' ? 'white' : color,
                    }}
                  >
                    {icon}
                  </span>
                  {label}
                </button>
              ))}
            </div>
          )}
        </AnswerFigure>

        {envelope.estimate !== null && (
          <EstimateCard
            envelope={{ ...envelope, estimate: envelope.estimate }}
            onEditLine={(index) => setLine(index ?? 'new')}
            onEditMargin={() => setEditingMargin(true)}
          />
        )}

        {/* One account: « Sur Livret A » under the figure (#430). */}
        {envelope.accounts.length > 1 && (
          <AccountsSection envelope={envelope} colors={accountColor} />
        )}

        {envelope.history.some((m) => m.totalCents !== 0) && (
          <EvolutionCard envelope={envelope} colors={accountColor} />
        )}
        <PaysForCard envelope={envelope} />
      </div>

      <AddWithdrawSheet
        mode={moving}
        onClose={() => setMoving(null)}
        envelope={envelope}
      />
      <EstimateLineSheet
        open={line !== null}
        index={typeof line === 'number' ? line : null}
        onClose={() => setLine(null)}
        envelope={envelope}
      />
      <EstimateMarginSheet
        open={editingMargin}
        onClose={() => setEditingMargin(false)}
        envelope={envelope}
      />
      <EnvelopeEditor
        open={editing}
        onOpenChange={setEditing}
        envelope={envelope}
      />
    </div>
  )
}
