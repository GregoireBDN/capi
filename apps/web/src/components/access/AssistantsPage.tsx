import { EmptyState, IconDisc, ItemRow } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { KeyRoundIcon, ShieldCheckIcon } from 'lucide-react'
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
import { AssistantCapabilities, AssistantRules } from './CapabilitySheets'
import { ConnectorSheet } from './ConnectorSheet'
import { ConnectSheet } from './ConnectSheet'
import { SkillSheet } from './SkillSheet'
import { StepDialog } from './StepDialog'
import { SectionTitle } from '#/components/shared'

/** The ways in that open a connector's sheet, and whose. */
const CONNECTORS: Partial<Record<string, 'claude' | 'chatgpt' | 'gemini'>> = {
  connector: 'claude',
  chatgpt: 'chatgpt',
  'gemini-app': 'gemini',
}

/** « Accès »: how many keys and connected apps can read the accounts. */
function AccessesRow({
  count,
  pending,
  onOpen,
}: {
  count: number
  pending: boolean
  onOpen: () => void
}) {
  return (
    <ItemRow
      leading={
        <IconDisc color="var(--chart-4)" tone="tint" shape="tile" size="lg">
          <KeyRoundIcon />
        </IconDisc>
      }
      title="Accès"
      subtitle={pending ? undefined : count === 0 ? 'Aucun accès' : undefined}
      amount={
        pending || count === 0 ? undefined : (
          <span className="text-[15px] font-semibold tabular-nums">
            {count}
          </span>
        )
      }
      onClick={onOpen}
    />
  )
}

/**
 * « Assistants » (#1054, redone with the assistants' own logos): their three
 * app icons, a tap showing one's ways in (this Mac, the phone and claude.ai
 * while remote access is on, the Skill), the ready questions, then « En
 * détail », four rows that each open a sheet: its rules, what it can see
 * (following the module switches), the accesses, the journal. Script keys
 * live in Réglages › Sécurité (#1053).
 */
export function AssistantsPage({ email }: { email: string }) {
  const tokens = useQuery(accessTokensQuery)
  const grants = useQuery(grantsQuery)
  const [way, setWay] = useState<ConnectWay | null>(null)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [accessesOpen, setAccessesOpen] = useState(false)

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
      <section className="space-y-2" aria-labelledby="my-assistants">
        <SectionTitle id="my-assistants" title="Mes assistants" />
        <AssistantsCard
          states={states}
          remoteOn={remoteOn}
          skill={skill}
          onConnect={setWay}
        />
      </section>

      <AskPhrases
        assistants={states
          .filter((state) => state.connected)
          .map((state) => state.assistant.id)}
      />

      <section className="space-y-2" aria-labelledby="assistant-details">
        <SectionTitle id="assistant-details" title="En détail" />
        <div className="card-surface rounded-card py-1">
          <AssistantRules />
          <AssistantCapabilities />
          <AccessesRow
            count={accesses.length}
            pending={tokens.isPending}
            onOpen={() => setAccessesOpen(true)}
          />
          <AssistantJournal />
        </div>
      </section>

      <p className="text-muted-foreground px-1 text-[12px] leading-snug">
        Claude, ChatGPT et Gemini sont des marques d’Anthropic, d’OpenAI et de
        Google, sans lien avec Capi.
      </p>

      <StepDialog
        open={accessesOpen}
        onOpenChange={setAccessesOpen}
        label="Accès actifs"
        description="Ce qui peut lire vos comptes en ce moment."
        title="Accès"
      >
        {tokens.isError ? (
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
          <ul aria-label="Accès actifs" className="-mx-3">
            {accesses.map((access) => (
              <AccessRow
                key={access.key}
                access={access}
                onOpen={() => setOpenKey(access.key)}
              />
            ))}
          </ul>
        )}
      </StepDialog>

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
