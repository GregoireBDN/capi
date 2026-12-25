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
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  LockKeyhole,
  LockKeyholeOpen,
  Plus,
  ScanFace,
} from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import type { VaultStatusDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import { accountsQuery } from '#/lib/queries'
import { needsFreshSignIn, refusal } from '#/lib/refusal'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { T, TIGHT_TEXT } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { askFiling } from './ask'
import { EmptyFolders, Folders } from './Folders'
import { afterVault, documentsQuery, lockVault, unlockVault } from './queries'

/**
 * The vault closed: a lock and « Ouvrir », nothing else to understand. A
 * sign-in too old, or a session without the data key (#789), asks the
 * password in a half panel (`/coffre`).
 */
export function VaultClosed({ status }: { status: VaultStatusDto }) {
  const theme = useTheme()
  const [busy, setBusy] = useState(false)
  const open = async () => {
    haptic.key()
    if (!status.keyUnlocked) return router.push('/coffre')
    setBusy(true)
    try {
      await unlockVault()
      haptic.done()
    } catch (error) {
      const refused = refusal(error)
      const reason = vaultLockedReason(refused)
      if (needsFreshSignIn(error) || reason === 'key' || reason === 'no-key')
        router.push('/coffre')
      else {
        haptic.refused()
        toast({ text: documentErrorMessage(refused) })
      }
    } finally {
      setBusy(false)
    }
  }
  return (
    <View style={{ alignItems: 'center', gap: 18, paddingTop: 26 }}>
      <Disc icon={LockKeyhole} color={theme.primary} size={132} />
      <View style={{ alignItems: 'center', gap: 4 }}>
        <T size={22} weight={600} accessibilityRole="header">
          Coffre fermé
        </T>
        {status.count > 0 && (
          <T size={16.5} color={theme.muted} tabular>
            {vaultContents(status.count, status.usedBytes)}
          </T>
        )}
      </View>
      <View style={{ alignSelf: 'stretch' }}>
        <Button
          icon={ScanFace}
          label="Ouvrir"
          busy={busy}
          onPress={() => void open()}
        />
      </View>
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
