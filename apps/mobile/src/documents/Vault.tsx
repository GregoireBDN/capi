import {
  currentYear,
  documentErrorMessage,
  documentYears,
  formatSize,
  shownYear,
  vaultContents,
  vaultLockedReason,
  vaultTimeLeft,
  yearSections,
} from '@capi/shared/documents'
import type { DocumentKind } from '@capi/shared/documents'
import {
  VAULT_OK_MS,
  VAULT_SCAN_MAX_WIDTH,
  VAULT_SCAN_MIN_MS,
} from '@capi/shared/vault-scan'
import type { VaultPhase } from '@capi/shared/vault-scan'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  LockKeyholeOpen,
  Plus,
} from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import type { VaultStatusDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import { accountsQuery, queryClient } from '#/lib/queries'
import { needsFreshSignIn, refusal } from '#/lib/refusal'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { T, TIGHT_TEXT } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { askFiling } from './ask'
import { EmptyFolders, Folders } from './Folders'
import {
  afterVault,
  askVaultOpen,
  documentsQuery,
  lockVault,
  showVault,
} from './queries'
import { VaultScan } from './VaultScan'

const wait = (ms: number) =>
  new Promise<void>((done) => setTimeout(done, Math.max(0, ms)))

/**
 * The vault closed: the face scan alone, as wide as the page allows, is what
 * opens it, no key and no words, as on the web (the owner, 2026-12-26;
 * #1544). The frame closes on the face while the vault checks and turns to
 * the green yes once it said so, never before. A sign-in too old, or a
 * session without the data key (#789), asks the password in a half panel
 * (`/coffre`).
 */
export function VaultClosed({ status }: { status: VaultStatusDto }) {
  const still = useReducedMotion()
  const [phase, setPhase] = useState<VaultPhase>('closed')
  const open = async () => {
    if (phase !== 'closed') return
    haptic.key()
    if (!status.keyUnlocked) return router.push('/coffre')
    const start = Date.now()
    setPhase('checking')
    try {
      const opened = await askVaultOpen()
      haptic.done()
      if (!still) {
        await wait(VAULT_SCAN_MIN_MS - (Date.now() - start))
        setPhase('ok')
        // The list loads while the ring draws: no skeleton after it.
        await Promise.all([
          wait(VAULT_OK_MS),
          queryClient.prefetchQuery(documentsQuery).catch(() => undefined),
        ])
      }
      await showVault(opened)
    } catch (error) {
      setPhase('closed')
      const refused = refusal(error)
      const reason = vaultLockedReason(refused)
      if (needsFreshSignIn(error) || reason === 'key' || reason === 'no-key')
        router.push('/coffre')
      else {
        haptic.refused()
        toast({ text: documentErrorMessage(refused) })
      }
    }
  }
  return (
    <View style={{ alignItems: 'center', paddingTop: 26 }}>
      <Press
        sink={0.97}
        accessibilityLabel={
          status.count > 0
            ? `Ouvrir le coffre, ${vaultContents(status.count, status.usedBytes)}`
            : 'Ouvrir le coffre'
        }
        accessibilityState={{ busy: phase === 'checking' }}
        onPress={() => void open()}
        style={{ width: '100%', maxWidth: VAULT_SCAN_MAX_WIDTH }}
      >
        <VaultScan phase={phase} />
      </Press>
    </View>
  )
}

/** « 4:59 » until the vault closes, ticking: a tap closes it now. */
function TimerPill({ openUntil }: { openUntil: string }) {
  const theme = useTheme()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const { seconds, text } = vaultTimeLeft(openUntil, now)
  useEffect(() => {
    if (seconds === 0) void afterVault()
  }, [seconds])
  return (
    <Press
      sink={0.94}
      accessibilityLabel={`Fermer le coffre, encore ${text}`}
      onPress={() => {
        haptic.key()
        void lockVault()
      }}
      style={{
        height: 52,
        borderRadius: 26,
        paddingHorizontal: 16,
        gap: 8,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.band,
      }}
    >
      <LockKeyholeOpen size={20} color={theme.primary} />
      <T weight={600} tabular maxFontSizeMultiplier={TIGHT_TEXT}>
        {text}
      </T>
    </Press>
  )
}

/** ‹ 2026 ›, between the first year with documents and this one. */
function YearKeys({
  year,
  min,
  max,
  onChange,
}: {
  year: number
  min: number
  max: number
  onChange: (year: number) => void
}) {
  const turn = (by: number) => {
    haptic.key()
    onChange(year + by)
  }
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <RoundKey
        kind="band"
        icon={ChevronLeft}
        label="Année précédente"
        disabled={year <= min}
        onPress={() => turn(-1)}
      />
      <T size={20} weight={600} tabular accessibilityRole="header">
        {year}
      </T>
      <RoundKey
        kind="band"
        icon={ChevronRight}
        label="Année suivante"
        disabled={year >= max}
        onPress={() => turn(1)}
      />
    </View>
  )
}

/**
 * The vault open: « Ajouter un PDF » and the time left, the year between
 * ‹ › (the owner's « année par année », 2026-12-09), its documents by kind
 * as folders, a folder opening on its months; the space used.
 */
export function VaultOpen({ status }: { status: VaultStatusDto }) {
  const theme = useTheme()
  const documents = useQuery(documentsQuery)
  const accounts = useQuery(accountsQuery).data ?? []
  const [chosen, setChosen] = useState<number | null>(null)
  const [folderKey, setFolderKey] = useState<string | null>(null)
  // A list refused (the vault closed meanwhile): show the lock again.
  const locked = vaultLockedReason(refusal(documents.error)) !== null
  useEffect(() => {
    if (locked) void afterVault()
  }, [locked])

  const add = async (kind?: DocumentKind) => {
    haptic.open()
    try {
      const file = (await pickFiles('pdf')).at(0)
      if (file) askFiling({ file, kind })
    } catch {
      haptic.refused()
      toast({ text: 'Impossible d’ouvrir ce fichier' })
    }
  }

  const docs = documents.data ?? []
  const years = documentYears(docs)
  const year = shownYear(docs, chosen)
  const sections = yearSections(docs, year, accounts)
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button
            icon={Plus}
            label="Ajouter un PDF"
            onPress={() => void add()}
          />
        </View>
        {status.openUntil && <TimerPill openUntil={status.openUntil} />}
      </View>
      {documents.isPending && (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 220,
            borderRadius: 30,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
      {documents.data && docs.length === 0 && (
        <EmptyFolders onAdd={(kind) => void add(kind)} />
      )}
      {docs.length > 0 && (
        <>
          <YearKeys
            year={year}
            min={Math.min(years.at(-1) ?? year, year)}
            max={Math.max(currentYear(), years.at(0) ?? year)}
            onChange={setChosen}
          />
          {sections.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              color={theme.chart1}
              title={`Rien en ${year}`}
            />
          ) : (
            <Folders
              sections={sections}
              accounts={accounts}
              openKey={folderKey}
              onToggle={(section) =>
                setFolderKey(section.key === folderKey ? null : section.key)
              }
              onOpen={(doc) =>
                router.push({ pathname: '/document', params: { id: doc.id } })
              }
            />
          )}
          <T
            size={15}
            color={theme.muted}
            tabular
            style={{ textAlign: 'center' }}
          >
            {formatSize(status.usedBytes)} sur {formatSize(status.quotaBytes)}
          </T>
        </>
      )}
    </>
  )
}
