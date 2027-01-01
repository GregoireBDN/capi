import { formatWholeEuros } from '@capi/shared/money'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import {
  withCoinsWorth,
  worthGroups,
  worthParts,
  worthTotal,
} from '@capi/shared/welcome-worth'
import type { WorthFamily } from '@capi/shared/welcome-worth'
import {
  AnswerFigure,
  Button,
  IconDisc,
  Skeleton,
  SplitBar,
  deep,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { ChevronRightIcon } from 'lucide-react'
import { cryptoPortfolioQuery } from '#/components/crypto'
import { ACCOUNT_TYPE_ICONS, SoonBadge } from '#/components/shared'
import { useAccountTypeClosed } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import { PickRow, PickRows } from './parts'

/** One blue: as it is, and gone deep. */
const COLORS: Record<WorthFamily, string> = {
  liquid: 'var(--primary)',
  invested: deep('var(--primary)'),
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
  const isClosed = useAccountTypeClosed()
  const coins = useQuery({
    ...cryptoPortfolioQuery,
    enabled: !!query.data?.some(({ type }) => type === 'crypto'),
  })
  const accounts = withCoinsWorth(query.data ?? [], coins.data?.accounts)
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
            <SplitBar parts={parts} size="lg" gap label="Ce que tu as" />
          )}
        </AnswerFigure>
      )}
      <div className="space-y-1.5">
        <h2 className="px-1 font-semibold">Tu as aussi&nbsp;?</h2>
        {worthGroups(accounts, isClosed).map(
          ({ key, label: family, lines }) => (
            <section key={key} aria-label={family} className="space-y-1">
              <FamilyName color={COLORS[key]}>{family}</FamilyName>
              <PickRows>
                {lines.map(({ kind, label, added, cents, soon }) => {
                  const { icon: Icon } = ACCOUNT_TYPE_ICONS[kind]
                  return (
                    <PickRow
                      key={kind}
                      label={label}
                      soon={soon}
                      leading={
                        <IconDisc
                          color={soon ? null : COLORS[key]}
                          tone={soon ? 'muted' : added ? 'solid' : 'tint'}
                          size="sm"
                        >
                          <Icon />
                        </IconDisc>
                      }
                      trailing={
                        soon ? (
                          <SoonBadge />
                        ) : cents !== null ? (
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
            </section>
          ),
        )}
      </div>
      <Button size="lg" fullWidth className="mt-auto sm:mt-0" onClick={onDone}>
        Continuer
      </Button>
    </>
  )
}

/** A family's name, its dot the colour it has in the bar. */
function FamilyName({ color, children }: { color: string; children: string }) {
  return (
    <h3 className="text-muted-foreground flex items-center gap-2 px-1 text-[15px] font-medium">
      <span
        aria-hidden
        className="size-2.5 rounded-full"
        style={{ backgroundColor: color }}
      />
      {children}
    </h3>
  )
}
