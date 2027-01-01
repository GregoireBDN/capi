import { ItemRow } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { KeyRoundIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { accessTokensQuery } from '#/components/access-tokens'
import { grantsQuery } from '#/components/oauth'
import { AssistantJournal } from './AssistantJournal'
import { AssistantsCard } from './AssistantsCard'
import type { ConnectWay } from './AssistantsCard'
import { SKILL_VERSION } from '@capi/shared'
import { mergeAccesses } from '@capi/shared/accesses'
import { assistantStates, skillStateOf } from '@capi/shared/assistants'
import { AssistantCapabilities } from './CapabilitySheets'
import { ConnectorSheet } from './ConnectorSheet'
import { ConnectSheet } from './ConnectSheet'
import { DETAIL_ROW, DetailTile, DetailWord } from './DetailRow'
import { AccessList } from './ScriptKeys'
import { SkillSheet } from './SkillSheet'

/** The ways in that open a connector's sheet, and whose. */
const CONNECTORS: Partial<Record<string, 'claude' | 'chatgpt' | 'gemini'>> = {
  connector: 'claude',
  chatgpt: 'chatgpt',
  'gemini-app': 'gemini',
}

/**
 * « Assistants » (#1054, redone #1788 on the owner's choices): one card per
 * assistant, its rounds saying where it is connected, a tap opening its
 * window of tiles; the ones to come on one line; then one card of three
 * rows: the journal, what an assistant can do (#1290), and « Accès », which
 * unfolds every key and connected app, the script keys with them (#1291).
 * The ready questions left the page (the search takes them).
 */
export function AssistantsPage({ email }: { email: string }) {
  const tokens = useQuery(accessTokensQuery)
  const grants = useQuery(grantsQuery)
  const [way, setWay] = useState<ConnectWay | null>(null)
  const [accessesOpen, setAccessesOpen] = useState(false)

  // `null`: remote access is off on this server (the API answers 404).
  const remoteOn = grants.data != null
  const now = useMemo(() => new Date(), [tokens.data, grants.data])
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
  const accessCount = useMemo(
    () => mergeAccesses(tokens.data ?? [], grants.data ?? null, now).length,
    [tokens.data, grants.data, now],
  )
  const close = () => setWay(null)

  return (
    <>
      <AssistantsCard
        states={states}
        remoteOn={remoteOn}
        skill={skill}
        onConnect={setWay}
      />

      <div className="card-surface rounded-card py-1">
        <AssistantJournal />
        <AssistantCapabilities />
        <ItemRow
          leading={<DetailTile icon={KeyRoundIcon} />}
          title="Accès"
          className={DETAIL_ROW}
          trailing={<DetailWord>{accessCount}</DetailWord>}
          open={accessesOpen}
          aria-controls="assistant-accesses"
          onClick={() => setAccessesOpen((open) => !open)}
        />
      </div>

      {accessesOpen && (
        <section
          id="assistant-accesses"
          aria-label="Accès"
          className="space-y-2"
        >
          <AccessList email={email} apps={grants.data} />
        </section>
      )}

      <p className="text-muted-foreground px-1 text-[12px] leading-snug">
        Claude, ChatGPT, Gemini, Mistral, Grok et DeepSeek sont des marques de
        leurs propriétaires, sans lien avec Capi.
      </p>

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
    </>
  )
}
