import { formatWholeEuros } from '@capi/shared/money'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { worthLines, worthParts, worthTotal } from '@capi/shared/welcome-worth'
import type { WorthFamily } from '@capi/shared/welcome-worth'
import {
  AnswerFigure,
  Button,
  IconDisc,
  Legend,
  Skeleton,
  SplitBar,
  deep,
  pale,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { ChevronRightIcon } from 'lucide-react'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { accountsQuery } from '#/lib/queries'
import { PickRow, PickRows } from './parts'

/** One blue: as it is, pale, and gone deep. */
const COLORS: Record<WorthFamily, string> = {
  accounts: 'var(--primary)',
  savings: pale('var(--primary)'),
  investments: deep('var(--primary)'),
}

/**
 * « Tu as » (#1910, the owner's « Le total qui grandit », 2027-01-01): what
 * the accounts add up to, then every other kind, one a line (« Huit lignes
 * fines »). Touching one adds an account of that kind, and comes back here:
 * the figure and its bar have grown, and the line says what it holds.
 */
export function WorthStep({
  onKind,
  onDone,
}: {
  onKind: (kind: WelcomeAccountKind) => void
  onDone: () => void
}) {
  const query = useQuery(accountsQuery)
  const accounts = query.data ?? []
  const parts = worthParts(accounts).map((part) => ({
    ...part,
    color: COLORS[part.key],
  }))
  return (
    <>
      {query.isPending ? (
        <Skeleton className="h-28 w-full" aria-label="Chargement" />
      ) : (
        <AnswerFigure
          className="welcome-grow"
          label="Tu as"
          value={formatWholeEuros(worthTotal(accounts))}
        >
          {parts.length > 0 && (
            <>
              <SplitBar parts={parts} size="lg" gap label="Ce que tu as" />
              <Legend items={parts} />
            </>
          )}
        </AnswerFigure>
      )}
      <div className="space-y-1.5">
        <h2 className="px-1 font-semibold">Tu as aussi&nbsp;?</h2>
        <PickRows>
          {worthLines(accounts).map(({ kind, label, added, cents }) => {
            const { icon: Icon } = ACCOUNT_TYPE_ICONS[kind]
            return (
              <PickRow
                key={kind}
                label={label}
                leading={
                  <IconDisc
                    color="var(--primary)"
                    tone={added ? 'solid' : 'tint'}
                    size="sm"
                  >
                    <Icon />
                  </IconDisc>
                }
                trailing={
                  cents !== null ? (
                    <span className="shrink-0 tabular-nums">
                      {formatWholeEuros(cents)}
                    </span>
                  ) : (
                    <ChevronRightIcon
                      aria-hidden
                      className="text-muted-foreground size-4 shrink-0"
                    />
                  )
                }
                onSelect={() => onKind(kind)}
              />
            )
          })}
        </PickRows>
      </div>
      <Button size="lg" fullWidth className="mt-auto sm:mt-0" onClick={onDone}>
        Continuer
      </Button>
    </>
  )
}
