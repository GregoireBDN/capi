import {
  currentYear,
  documentErrorMessage,
  documentYears,
  formatSize,
  shownYear,
  vaultLockedReason,
  vaultTimeLeft,
  yearSections,
} from '@capi/shared/documents'
import type { DocumentKind } from '@capi/shared/documents'
import {
  VAULT_FLY_MS,
  VAULT_LEAVE_MS,
  VAULT_HANDOFF_MS,
  VAULT_OK_MS,
} from '@capi/shared/vault-folder'
import type { VaultPhase } from '@capi/shared/vault-folder'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  LockKeyholeOpen,
  Plus,
  ScanFace,
} from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import type { ComponentRef } from 'react'
import { View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import type { VaultStatusDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import { accountsQuery, queryClient } from '#/lib/queries'
import { needsFreshSignIn, refusal } from '#/lib/refusal'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { placeOf } from '#/ui/place-of'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { T, TIGHT_TEXT } from '#/ui/T'
import { toastFailed } from '#/ui/Toast'
import { askFiling } from './ask'
import { EmptyFolders, Folders } from './Folders'
import {
  afterVault,
  askVaultOpen,
  documentsQuery,
  lockVault,
  showVault,
} from './queries'
import {
  FlightContext,
  FlyIn,
  lastFolderPlace,
  markVaultYes,
  noteFolderPlace,
  vaultJustOpened,
} from './flight'
import { VaultFolder } from './VaultFolder'
import { radii } from '#/lib/tokens'

/** The page's own gap between blocks (`Screen`). */
const OPEN_GAP = 28

const wait = (ms: number) =>
  new Promise<void>((done) => setTimeout(done, Math.max(0, ms)))

/**
 * The vault closed: a folder alone on the page and its « Ouvrir » key, as
 * on the web (the owner's « Dossier », 2026-12-28; #1544). The folder opens
 * once the vault said yes, never before: until then only the key waits. A
 * sign-in too old, or a session without the data key (#789), asks the
 * password in a half panel (`/coffre`).
 */
export function VaultClosed({ status }: { status: VaultStatusDto }) {
  const still = useReducedMotion()
  const [phase, setPhase] = useState<VaultPhase>('closed')
  const [busy, setBusy] = useState(false)
  const folder = useRef<ComponentRef<typeof View>>(null)
  const room = useRef<ComponentRef<typeof View>>(null)
  const askPassword = () => router.push('/coffre')
  const open = async () => {
    if (phase !== 'closed' || busy) return
    haptic.key()
    if (!status.keyUnlocked) return askPassword()
    setBusy(true)
    try {
      const opened = await askVaultOpen()
      haptic.done()
      if (!still) {
        setPhase('ok')
        // The list loads while the folder opens: no skeleton after it.
        await Promise.all([
          // The blocks leave just before the sheets settle: one gesture.
          wait(VAULT_OK_MS - VAULT_HANDOFF_MS),
          queryClient.prefetchQuery(documentsQuery).catch(() => undefined),
        ])
        markVaultYes()
      }
      await showVault(opened)
    } catch (error) {
      setBusy(false)
      const refused = refusal(error)
      const reason = vaultLockedReason(refused)
      if (needsFreshSignIn(error) || reason === 'key' || reason === 'no-key')
        askPassword()
      else {
        haptic.refused()
        toastFailed(documentErrorMessage(refused))
      }
    }
  }
  return (
    // The folder in the middle of the room left, its key at the bottom,
    // just above the tab bar, under the thumb (the owner, 2026-12-28).
    <View ref={room} style={{ flex: 1, gap: 32 }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {/* The folder opens the vault too; its key says so. */}
        <Press
          sink={0.97}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          onPress={() => void open()}
        >
          <View
            ref={folder}
            onLayout={() =>
              void Promise.all([
                placeOf(room.current),
                placeOf(folder.current),
              ]).then(([around, place]) => {
                if (around && place)
                  noteFolderPlace({
                    onScreen: place.y,
                    under: place.y - around.y,
                  })
              })
            }
          >
            <VaultFolder phase={phase} />
          </View>
        </Press>
      </View>
      {/* Its work done, the key leaves the folder the floor. */}
      <Animated.View
        pointerEvents={phase === 'ok' ? 'none' : 'auto'}
        style={{
          opacity: phase === 'ok' ? 0 : 1,
          transitionProperty: 'opacity',
          transitionDuration: 150,
        }}
      >
        <Button
          icon={ScanFace}
          label="Ouvrir"
          busy={busy && phase !== 'ok'}
          onPress={() => void open()}
        />
      </Animated.View>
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
      toastFailed('Impossible d’ouvrir ce fichier')
    }
  }

  // Right after the yes, the folder sinks away while the blocks fly out of
  // it to their places (the owner's « Dossier », 2026-12-28).
  const still = useReducedMotion()
  const [leaving, setLeaving] = useState(() => vaultJustOpened() && !still)
  // Where the folder was, under this block's top: known at once, or the
  // folder would be missing from the first image.
  const [ghostTop, setGhostTop] = useState(
    () => lastFolderPlace()?.under ?? null,
  )
  const block = useRef<ComponentRef<typeof View>>(null)
  const folderTop = lastFolderPlace()?.onScreen ?? null
  useEffect(() => {
    if (!leaving) return
    const done = setTimeout(
      () => setLeaving(false),
      VAULT_LEAVE_MS + VAULT_FLY_MS * 2,
    )
    return () => clearTimeout(done)
  }, [leaving])

  const docs = documents.data ?? []
  const years = documentYears(docs)
  const year = shownYear(docs, chosen)
  const sections = yearSections(docs, year, accounts)
  return (
    <FlightContext.Provider value={leaving ? { folderY: folderTop } : null}>
      <View
        ref={block}
        onLayout={() =>
          void placeOf(block.current).then(
            (place) =>
              place && folderTop !== null && setGhostTop(folderTop - place.y),
          )
        }
        style={{ gap: OPEN_GAP }}
      >
        {leaving && ghostTop !== null && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: ghostTop,
              left: 0,
              right: 0,
              alignItems: 'center',
            }}
          >
            <VaultFolder phase="leaving" />
          </View>
        )}
        <FlyIn index={0}>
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
        </FlyIn>
        {documents.isPending && (
          <View
            accessibilityLabel="Chargement"
            style={{
              height: 220,
              borderRadius: radii.card,
              backgroundColor: theme.skeleton,
            }}
          />
        )}
        {documents.data && docs.length === 0 && (
          <EmptyFolders flyFrom={1} onAdd={(kind) => void add(kind)} />
        )}
        {docs.length > 0 && (
          <>
            <FlyIn index={1}>
              <YearKeys
                year={year}
                min={Math.min(years.at(-1) ?? year, year)}
                max={Math.max(currentYear(), years.at(0) ?? year)}
                onChange={setChosen}
              />
            </FlyIn>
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
                flyFrom={2}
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
      </View>
    </FlightContext.Provider>
  )
}
