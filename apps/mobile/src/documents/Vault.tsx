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
  VAULT_CHECK_MIN_MS,
  VAULT_FLY_MS,
  VAULT_FOLDER_MOUTH,
  VAULT_FOLDER_TOP,
  VAULT_LEAVE_MS,
  VAULT_OK_MS,
} from '@capi/shared/vault-folder'
import type { VaultPhase } from '@capi/shared/vault-folder'
import { useQuery } from '@tanstack/react-query'
import { router, useFocusEffect } from 'expo-router'
import {
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  LockKeyholeOpen,
  Plus,
} from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ComponentRef } from 'react'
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
import { placeOf } from '#/ui/place-of'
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
import { FlightContext, FlyIn, markVaultYes, vaultJustOpened } from './flight'
import { VaultFolder } from './VaultFolder'

/** The page's own gap between blocks (`Screen`). */
const OPEN_GAP = 28

const wait = (ms: number) =>
  new Promise<void>((done) => setTimeout(done, Math.max(0, ms)))

/**
 * The vault closed: a folder to touch, alone on the page, no key and no
 * words, as on the web (the owner's « Dossier », 2026-12-28; #1544). It
 * stays ajar while the vault checks or the password is asked, and opens
 * once the vault said yes, never before. A sign-in too old, or a session
 * without the data key (#789), asks the password in a half panel
 * (`/coffre`).
 */
export function VaultClosed({ status }: { status: VaultStatusDto }) {
  const still = useReducedMotion()
  const [phase, setPhase] = useState<VaultPhase>('closed')
  const asking = useRef(false)
  // Back from the password's panel without a yes: the folder shuts.
  useFocusEffect(
    useCallback(() => {
      if (!asking.current) setPhase('closed')
    }, []),
  )
  const askPassword = () => router.push('/coffre')
  const open = async () => {
    if (phase !== 'closed') return
    haptic.key()
    setPhase('checking')
    if (!status.keyUnlocked) return askPassword()
    const start = Date.now()
    asking.current = true
    try {
      const opened = await askVaultOpen()
      haptic.done()
      if (!still) {
        await wait(VAULT_CHECK_MIN_MS - (Date.now() - start))
        setPhase('ok')
        // The list loads while the folder opens: no skeleton after it.
        await Promise.all([
          wait(VAULT_OK_MS),
          queryClient.prefetchQuery(documentsQuery).catch(() => undefined),
        ])
        markVaultYes()
      }
      await showVault(opened)
    } catch (error) {
      const refused = refusal(error)
      const reason = vaultLockedReason(refused)
      if (needsFreshSignIn(error) || reason === 'key' || reason === 'no-key')
        askPassword()
      else {
        setPhase('closed')
        haptic.refused()
        toast({ text: documentErrorMessage(refused) })
      }
    } finally {
      asking.current = false
    }
  }
  return (
    <View
      style={{
        alignItems: 'center',
        paddingTop: VAULT_FOLDER_TOP,
        paddingBottom: 40,
      }}
    >
      <Press
        sink={0.97}
        accessibilityLabel={
          status.count > 0
            ? `Ouvrir le coffre, ${vaultContents(status.count, status.usedBytes)}`
            : 'Ouvrir le coffre'
        }
        accessibilityState={{ busy: phase === 'checking' }}
        onPress={() => void open()}
      >
        <VaultFolder phase={phase} />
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

  // Right after the yes, the folder sinks away while the blocks fly out of
  // it to their places (the owner's « Dossier », 2026-12-28).
  const still = useReducedMotion()
  const [leaving, setLeaving] = useState(() => vaultJustOpened() && !still)
  const [mouthY, setMouthY] = useState<number | null>(null)
  const ghost = useRef<ComponentRef<typeof View>>(null)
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
    <FlightContext.Provider value={leaving ? { mouthY } : null}>
      <View style={{ gap: OPEN_GAP }}>
        {leaving && (
          <View
            ref={ghost}
            pointerEvents="none"
            onLayout={() =>
              void placeOf(ghost.current).then(
                (place) => place && setMouthY(place.y + VAULT_FOLDER_MOUTH),
              )
            }
            style={{
              position: 'absolute',
              top: VAULT_FOLDER_TOP,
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
              borderRadius: 30,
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
