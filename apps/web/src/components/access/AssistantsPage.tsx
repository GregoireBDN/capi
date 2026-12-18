import { EmptyState, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { ShieldCheckIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  accessTokenErrorMessage,
  accessTokensQuery,
} from '#/components/access-tokens'
import { grantsQuery } from '#/components/oauth'
import { AccessDetailSheet } from './AccessDetailSheet'
import { AccessRow } from './AccessRows'
import { mergeAccesses } from './accesses'
import { AskPhrases } from './AskPhrases'
import { AssistantJournal } from './AssistantJournal'
import { AssistantsCard } from './AssistantsCard'
import type { ConnectWay } from './AssistantsCard'
import { SKILL_VERSION } from '@capi/shared'
import { assistantStates, skillStateOf } from './assistants'
import { CapabilityGrid } from './CapabilityGrid'
import { ConnectorSheet } from './ConnectorSheet'
import { ConnectSheet } from './ConnectSheet'
import { SkillSheet } from './SkillSheet'

/** The ways in that open a connector's sheet, and whose. */
const CONNECTORS: Partial<Record<string, 'claude' | 'chatgpt' | 'gemini'>> = {
  connector: 'claude',
  chatgpt: 'chatgpt',
  'gemini-app': 'gemini',
}

/**
 * « Assistants » (#1054, out of Réglages › « Claude et accès », #329): one
 * card per assistant, connected or not, Claude's ways in (this Mac, the
 * phone and claude.ai while remote access is on, the Skill), what Claude
 * can reach as icons following the module switches, then every access in
 * one list. Script keys live in Réglages › Sécurité (#1053).
 */
export function AssistantsPage({ email }: { email: string }) {
  const tokens = useQuery(accessTokensQuery)
  const grants = useQuery(grantsQuery)
  const [way, setWay] = useState<ConnectWay | null>(null)
  const [openKey, setOpenKey] = useState<string | null>(null)

  // `null`: remote access is off on this server (the API answers 404).
  const remoteOn = grants.data != null
  const now = useMemo(() => new Date(), [tokens.data, grants.data])
  const accesses = useMemo(
    () => mergeAccesses(tokens.data ?? [], grants.data, now),
    [tokens.data, grants.data, now],
  )
  const states = useMemo(
    () => assistantStates(tokens.data ?? [], grants.data, now),
    [tokens.data, grants.data, now],
  )
  const skill = useMemo(
    () =>
      skillStateOf(
        { tokens: tokens.data ?? [], grants: grants.data },
        SKILL_VERSION,
        now,
      ),
    [tokens.data, grants.data, now],
  )
  const opened = accesses.find((access) => access.key === openKey) ?? null
  const close = () => setWay(null)

  return (
    <>
      <AssistantsCard
        states={states}
        remoteOn={remoteOn}
        skill={skill}
        onConnect={setWay}
      />

      <AskPhrases
        assistants={states
          .filter((state) => state.connected)
          .map((state) => state.assistant.id)}
      />

      <CapabilityGrid />

      <section className="space-y-2" aria-labelledby="active-accesses">
        <h2
          id="active-accesses"
          className="text-muted-foreground px-1 text-sm font-medium"
        >
          Accès actifs
        </h2>
        {tokens.isPending ? (
          <Skeleton className="h-28 w-full rounded-xl" />
        ) : tokens.isError ? (
          <p className="text-destructive text-sm">
            {accessTokenErrorMessage(tokens.error)}
          </p>
        ) : accesses.length === 0 ? (
          <EmptyState
            variant="inline"
            icon={<ShieldCheckIcon />}
            tone="var(--chart-3)"
            title="Aucun accès"
          />
        ) : (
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
        )}
      </section>

      <AssistantJournal />

      <ConnectSheet
        target={way === 'mac' ? 'mac' : way === 'gemini-cli' ? 'gemini' : null}
        onClose={close}
        email={email}
        takenNames={(tokens.data ?? []).map((token) => token.name)}
      />
      <ConnectorSheet
        assistant={CONNECTORS[way ?? ''] ?? null}
        onClose={close}
      />
      <SkillSheet open={way === 'skill'} skill={skill} onClose={close} />
      <AccessDetailSheet access={opened} onClose={() => setOpenKey(null)} />
    </>
  )
}
