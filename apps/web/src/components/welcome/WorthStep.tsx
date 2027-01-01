import { formatWholeEuros } from '@capi/shared/money'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import {
  withCoinsWorth,
  worthFamily,
  worthGroups,
  worthHeld,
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
import { ChevronRightIcon, PencilIcon } from 'lucide-react'
import type { AccountDto } from '#/api'
import { cryptoPortfolioQuery } from '#/components/crypto'
import { ACCOUNT_TYPE_ICONS, SoonBadge } from '#/components/shared'
import { useAccountTypeClosed, useModules } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import type { NamedAccount } from './NameStep'
import { PickRow, PickRows, StepTitle } from './parts'

/** One blue: as it is, and gone deep. */
const COLORS: Record<WorthFamily, string> = {
  liquid: 'var(--primary)',
  invested: deep('var(--primary)'),
}

/**
 * « Tu as » (#1910, the owner's « Le total qui grandit » and « Huit lignes
 * fines », 2027-01-01), the one screen every account is added from: the
 * total, the accounts already there, each renamed with a touch, then a line
 * a kind of what was kept just before, to add one, as many as one has.
 */
export function WorthStep({
  onKind,
  onName,
  onBack,
  onDone,
}: {
  onKind: (kind: WelcomeAccountKind) => void
  /** An account already there, touched to change its name. */
  onName: (account: NamedAccount) => void
  onBack: () => void
  onDone: () => void
}) {
  const query = useQuery(accountsQuery)
  const coins = useQuery({
    ...cryptoPortfolioQuery,
    enabled: !!query.data?.some(({ type }) => type === 'crypto'),
  })
  const held = withCoinsWorth(worthHeld(query.data ?? []), coins.data?.accounts)
  const groups = worthGroups(useModules(), useAccountTypeClosed())
  return (
    <>
      {query.isPending ? (
        <Skeleton className="h-28 w-full" aria-label="Chargement" />
      ) : held.length === 0 ? (
        <StepTitle small title="Ajoute tes comptes" />
      ) : (
        <Held accounts={held} onName={onName} />
      )}
      <div className="space-y-1.5">
        {held.length > 0 && (
          <h2 className="px-1 font-semibold">Tu as aussi&nbsp;?</h2>
        )}
        {groups.map(({ key, label: family, lines }) => (
          <section key={key} aria-label={family} className="space-y-1">
            {groups.length > 1 && (
              <FamilyName color={COLORS[key]}>{family}</FamilyName>
            )}
            <PickRows>
              {lines.map(({ kind, label, soon }) => {
                const { icon: Icon } = ACCOUNT_TYPE_ICONS[kind]
                return (
                  <PickRow
                    key={kind}
                    label={label}
                    soon={soon}
                    leading={
                      <IconDisc
                        color={soon ? null : COLORS[key]}
                        tone={soon ? 'muted' : 'solid'}
                        size="sm"
                      >
                        <Icon />
                      </IconDisc>
                    }
                    trailing={
                      soon ? (
                        <SoonBadge />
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
        ))}
      </div>
      {/* They stay in sight under a list that grows. */}
      <div className="from-background sticky from-75% bottom-0 z-10 -mx-1 mt-auto grid grid-cols-2 gap-2 bg-linear-to-t to-transparent px-1 pt-4 pb-3 sm:mt-0">
        <Button variant="secondary" size="lg" fullWidth onClick={onBack}>
          Retour
        </Button>
        <Button size="lg" fullWidth onClick={onDone}>
          Continuer
        </Button>
      </div>
    </>
  )
}

/** The total, its bar, and the accounts it adds up. */
function Held({
  accounts,
  onName,
}: {
  accounts: readonly AccountDto[]
  onName: (account: NamedAccount) => void
}) {
  const parts = worthParts(accounts).map((part) => ({
    ...part,
    color: COLORS[part.key],
  }))
  return (
    <>
      <AnswerFigure
        className="welcome-grow"
        label="Tu as"
        value={formatWholeEuros(worthTotal(accounts))}
      >
        {parts.length > 0 && (
          <SplitBar parts={parts} size="lg" gap label="Ce que tu as" />
        )}
      </AnswerFigure>
      <section aria-label="Tes comptes">
        <PickRows>
          {accounts.map((account) => {
            const { icon: Icon } = ACCOUNT_TYPE_ICONS[account.type]
            return (
              <PickRow
                key={account.id}
                label={account.name}
                leading={
                  <IconDisc
                    color={COLORS[worthFamily(account.type)]}
                    tone="solid"
                    size="sm"
                  >
                    <Icon />
                  </IconDisc>
                }
                trailing={
                  <>
                    {account.balanceCents !== null && (
                      <span className="shrink-0 tabular-nums">
                        {formatWholeEuros(account.balanceCents)}
                      </span>
                    )}
                    <PencilIcon
                      role="img"
                      aria-label="Renommer"
                      className="text-muted-foreground size-4 shrink-0"
                    />
                  </>
                }
                onSelect={() => onName(account)}
              />
            )
          })}
        </PickRows>
      </section>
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
