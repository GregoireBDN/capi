import { AnswerFigure, Button, Card, IconDisc } from '@capi/ui'
import { useNavigate } from '@tanstack/react-router'
import {
  ArrowRightIcon,
  CheckIcon,
  CircleCheckIcon,
  TrendingUpIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { PageHeader } from '#/components/app-shell'
import { formatCents, formatSignedWholeEuros } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { afterSteps, endSync, useImportRun } from './import-run'
import type { PlacementChange } from './import-run'
import { RunSteps } from './RunSteps'

const deltaTone = (cents: number) =>
  cents > 0 ? 'good' : cents < 0 ? 'bad' : 'neutral'

/** The accounts read that had nothing new, a ✓ each. */
function Unchanged({ names }: { names: string[] }) {
  return (
    <Card className="gap-0 px-4 py-2">
      {names.map((name, index) => (
        <div key={index} className="flex min-h-12 items-center gap-3">
          <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
          <CheckIcon
            aria-label="À jour"
            className="text-success-foreground dark:text-success size-5 shrink-0"
          />
        </div>
      ))}
    </Card>
  )
}

/** What the placements read are worth, and how far they moved. */
function Placements({ placements }: { placements: PlacementChange[] }) {
  const sum = (key: 'valueCents' | 'deltaCents') =>
    placements.reduce((total, placement) => total + placement[key], 0)
  const delta = sum('deltaCents')
  return (
    <>
      <AnswerFigure
        label="Depuis la dernière synchro"
        value={formatSignedWholeEuros(delta)}
        tone={deltaTone(delta)}
        size="page"
      />
      <Card className="gap-0 px-4 py-2">
        {placements.map(({ name, valueCents, deltaCents }, index) => (
          <div key={index} className="flex min-h-14 items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{name}</span>
              <span className="text-muted-foreground text-sm whitespace-nowrap">
                {formatCents(valueCents)}
              </span>
            </span>
            <span
              className={
                deltaCents > 0
                  ? 'text-chart-delta-good font-semibold whitespace-nowrap'
                  : deltaCents < 0
                    ? 'text-chart-delta-bad font-semibold whitespace-nowrap'
                    : 'text-muted-foreground font-semibold whitespace-nowrap'
              }
            >
              {formatSignedWholeEuros(deltaCents)}
            </span>
          </div>
        ))}
      </Card>
    </>
  )
}

const TITLES = {
  unchanged: { title: 'Rien de nouveau', icon: <CircleCheckIcon /> },
  placements: { title: 'Placements', icon: <TrendingUpIcon /> },
}

/**
 * `/import/summary`: the last steps of a read of everything connected
 * (#1478, the owner, 2026-12-26), after its statements: one step for all
 * the accounts that had nothing new, one for how the placements moved
 * since their last read. Kept in this tab only: reloaded, back to the
 * dashboard.
 */
export function SyncSummaryPage() {
  const navigate = useNavigate()
  const run = useImportRun()
  const [at, setAt] = useState(0)
  const steps = run.sync ? afterSteps(run.sync.after) : []
  const kind = steps.at(at)

  useEffect(() => {
    if (!kind) void navigate({ to: ROUTES.dashboard, replace: true })
  }, [kind, navigate])
  if (!run.sync || !kind) return null

  const { statements, after } = run.sync
  const last = at === steps.length - 1
  const next = () => {
    if (!last) return setAt(at + 1)
    endSync()
    void navigate({ to: ROUTES.dashboard, replace: true })
  }
  const { title, icon } = TITLES[kind]
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        leading={
          <IconDisc color="var(--primary)" tone="tint" size="xl">
            {icon}
          </IconDisc>
        }
      />
      <RunSteps
        at={statements + at + 1}
        total={statements + steps.length}
      />
      {kind === 'unchanged' ? (
        <Unchanged names={after.unchanged} />
      ) : (
        <Placements placements={after.placements} />
      )}
      <Button size="lg" fullWidth onClick={next}>
        {last ? (
          <>
            <CheckIcon aria-hidden />
            Terminé
          </>
        ) : (
          <>
            Suivant
            <ArrowRightIcon aria-hidden />
          </>
        )}
      </Button>
    </div>
  )
}
