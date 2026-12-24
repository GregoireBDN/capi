import { Link } from '@tanstack/react-router'
import { Button, AnswerFigure, Badge, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { ListPlusIcon, PencilIcon } from 'lucide-react'
import { useState } from 'react'
import { PageHeader, PageTile } from '#/components/app-shell'
import { formatWholeEuros } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { LoadError } from '#/components/errors'
import { EnvelopeIcon } from './EnvelopeAvatar'
import { EnvelopeEditor } from './EnvelopeEditor'
import {
  AccountsSection,
  MonthlyEffort,
  MoveButtons,
  TargetRing,
} from './EnvelopeSections'
import { EstimateCard } from './EstimateCard'
import { EstimateLineSheet, EstimateMarginSheet } from './EstimateLineSheet'
import { dueText, heroCents, pagePlanText } from '@capi/shared/envelopes'
import { envelopeColor } from './colors'
import { EnvelopeProgress } from './EstimateProgress'
import { AddWithdrawSheet } from './AddWithdrawSheet'
import type { AddOrWithdraw } from './AddWithdrawSheet'
import { envelopeQuery } from './queries'

const BACK = { label: 'Réserves', to: ROUTES.reserves } as const

/**
 * An envelope's page (#428; « A · Barre parlante », #1095): the total over
 * its target with a talk bar in its colour and what it takes per month, « Ajouter », « Retirer » and
 * « Modifier »; then « Où est l’argent », one card per account, in one
 * column (E, #1095).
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
        <LoadError
          error={detail.error}
          onRetry={() => detail.refetch()}
          goneTitle="Enveloppe introuvable"
          fallback={
            <Button asChild size="lg">
              <Link to={ROUTES.reserves}>Mes réserves</Link>
            </Button>
          }
        />
      </div>
    )
  }
  const envelope = detail.data
  const color = envelopeColor(envelope)
  const plan = pagePlanText(envelope)
  const hasMonthly =
    envelope.plan.requiredMonthlyCents !== null &&
    !envelope.plan.reached &&
    !envelope.plan.targetDatePassed

  return (
    <div className="@container space-y-6">
      <PageHeader
        title={envelope.name}
        compactTitle
        back={BACK}
        // Its icon on a tile of its colour, the way back (the owner,
        // #1095: at the level of the Réserves piggy bank).
        leading={
          <PageTile
            icon={<EnvelopeIcon envelope={envelope} />}
            color={color}
            back
          />
        }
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
          aside={
            <TargetRing
              envelope={envelope}
              cents={heroCents(envelope)}
              color={color}
            />
          }
        >
          <EnvelopeProgress envelope={envelope} color={color} />
          <MonthlyEffort envelope={envelope} color={color} />
          {plan && !hasMonthly && (
            <p className="bg-muted w-fit rounded-full px-3 py-1 text-sm font-medium">
              {plan}
            </p>
          )}
          {!envelope.archived && (
            <MoveButtons
              color={color}
              canWithdraw={envelope.totalCents > 0}
              onMove={setMoving}
            />
          )}
        </AnswerFigure>

        {envelope.estimate !== null && (
          <EstimateCard
            envelope={{ ...envelope, estimate: envelope.estimate }}
            onEditLine={(index) => setLine(index ?? 'new')}
            onEditMargin={() => setEditingMargin(true)}
          />
        )}

        {/* « Où est l'argent », even for one account; « Paie pour » is in
            « Modifier » and the month history is gone (#1095). */}
        {envelope.accounts.length > 0 && (
          <AccountsSection envelope={envelope} />
        )}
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
