import { Button, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { PlusIcon, SmartphoneIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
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
 * The personal access keys, in Réglages › Sécurité (#1053): a script
 * reads Capi with one whatever « Assistant IA » says, so they live here,
 * not on the assistants' page. Each key opens its detail; « Nouvelle clé »
 * makes a script's, « Clé de capture » the phone's (#1017: it only notes
 * payments « à confirmer »).
 */
export function ScriptKeys({ email }: { email: string }) {
  const tokens = useQuery(accessTokensQuery)
  const [creating, setCreating] = useState<TokenTarget | null>(null)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const keys = useMemo(
    () => mergeAccesses(tokens.data ?? [], null, new Date()),
    [tokens.data],
  )
  const opened = keys.find((key) => key.key === openKey) ?? null

  return (
    <>
      {tokens.isPending ? (
        <Skeleton className="h-14 w-full rounded-xl" />
      ) : tokens.isError ? (
        <p className="text-destructive text-sm">
          {accessTokenErrorMessage(tokens.error)}
        </p>
      ) : (
        keys.length > 0 && (
          <ul
            aria-label="Clés d’accès"
            className="card-surface rounded-card overflow-hidden py-1"
          >
            {keys.map((key) => (
              <AccessRow
                key={key.key}
                access={key}
                onOpen={() => setOpenKey(key.key)}
              />
            ))}
          </ul>
        )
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
      <Button
        type="button"
        variant="secondary"
        outline
        className="w-full"
        iconStart={<SmartphoneIcon />}
        onClick={() => setCreating('phone')}
      >
        Clé de capture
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
