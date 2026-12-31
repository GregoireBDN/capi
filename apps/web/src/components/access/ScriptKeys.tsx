import { Button, EmptyState, Skeleton } from '@capi/ui'
import { CAPTURE_WORDS } from '@capi/shared/capture-setup'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { PlusIcon, ShieldCheckIcon, SmartphoneIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { OAuthGrantDto } from '#/api/types.gen'
import {
  accessTokenErrorMessage,
  accessTokensQuery,
} from '#/components/access-tokens'
import { AccessDetailSheet } from './AccessDetailSheet'
import { AccessRow } from './AccessRows'
import { mergeAccesses } from '@capi/shared/accesses'
import { ConnectSheet } from './ConnectSheet'
import type { TokenTarget } from './ConnectSheet'

/**
 * Every access, listed once (#1291): the personal keys (Claude on a Mac, a
 * script, the capture key) and, with `apps`, the apps connected through the
 * connector. Each opens its detail; « Nouvelle clé » makes a script's,
 * the phone's is made in Réglages › Saisie automatique (#1821). On the Assistants page, and in Réglages › Sécurité while
 * « Assistant IA » is off: a script reads Capi whatever that switch says
 * (#1053).
 */
export function AccessList({
  email,
  apps = null,
}: {
  email: string
  /** The connected apps; `null` where only the keys are listed. */
  apps?: readonly OAuthGrantDto[] | null
}) {
  const tokens = useQuery(accessTokensQuery)
  const [creating, setCreating] = useState<TokenTarget | null>(null)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const accesses = useMemo(
    () => mergeAccesses(tokens.data ?? [], apps, new Date()),
    [tokens.data, apps],
  )
  const opened = accesses.find((access) => access.key === openKey) ?? null

  return (
    <>
      {tokens.isPending ? (
        <Skeleton className="h-14 w-full rounded-xl" />
      ) : tokens.isError ? (
        <p className="text-destructive text-sm">
          {accessTokenErrorMessage(tokens.error)}
        </p>
      ) : accesses.length > 0 ? (
        <ul
          aria-label="Accès actifs"
          className="card-surface rounded-card overflow-hidden py-1"
        >
          {accesses.map((access) => (
            <AccessRow
              key={access.key}
              access={access}
              onOpen={() => setOpenKey(access.key)}
            />
          ))}
        </ul>
      ) : (
        <EmptyState
          variant="inline"
          icon={<ShieldCheckIcon />}
          tone="var(--chart-3)"
          title="Aucun accès"
        />
      )}
      <Button
        type="button"
        variant="secondary"
        outline
        className="w-full"
        iconStart={<PlusIcon />}
        onClick={() => setCreating('script')}
      >
        Nouvelle clé
      </Button>
      <Button asChild variant="secondary" outline className="w-full">
        <Link to="/settings/capture">
          <SmartphoneIcon aria-hidden />
          {CAPTURE_WORDS.title}
        </Link>
      </Button>
      <ConnectSheet
        target={creating}
        onClose={() => setCreating(null)}
        email={email}
        takenNames={(tokens.data ?? []).map((token) => token.name)}
      />
      <AccessDetailSheet access={opened} onClose={() => setOpenKey(null)} />
    </>
  )
}

/** The keys alone, for Réglages › Outils connectés. */
export function ScriptKeys({ email }: { email: string }) {
  return <AccessList email={email} />
}
