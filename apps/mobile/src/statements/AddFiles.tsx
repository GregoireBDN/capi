import { uploadErrorMessage } from '@capi/shared/import-errors'
import { pdfTitle } from '@capi/shared/import-preview'
import { isPdfFile } from '@capi/shared/import-queue'
import { firstAccountId } from '@capi/shared/statements'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  Check,
  FileQuestion,
  FileSpreadsheet,
  FileUp,
  FileWarning,
  Landmark,
  ReceiptEuro,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ActivityIndicator, View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { moduleOff } from '#/lib/pages'
import { useModules } from '#/lib/queries'
import { openNewPayslip } from '#/salary/open'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import { AccountPills } from './AccountPills'
import { KeepPdf } from './KeepPdf'
import { pickFiles } from '#/lib/pick-files'
import { importsQuery, previewFile, refusal } from './queries'
import { queueNext, queuePreviewed, startQueue, useQueue } from './queue'
import type { Queued } from './queue'

const openPreview = (importId: string) => {
  haptic.open()
  router.push(`/import/${importId}`)
}

/**
 * The top of Relevés: « Ajouter un relevé » and the account a bank export
 * goes to; once files are chosen, each in turn (#793): its preview, or
 * « Quel compte ? », or why Capi cannot read it.
 */
export function AddFiles({
  accounts,
  defaultAccountId,
}: {
  /** The accounts that take an import. */
  accounts: AccountDto[]
  /** The account the page was opened from. */
  defaultAccountId?: string
}) {
  const queue = useQueue()
  const current = queue?.items[queue.at]
  return (
    <View style={{ gap: 12 }}>
      {queue && queue.items.length > 1 && (
        <Strip items={queue.items} at={queue.at} />
      )}
      {queue && current ? (
        <Step
          key={queue.at}
          item={current}
          importId={queue.importId}
          accounts={accounts}
        />
      ) : (
        <Start accounts={accounts} defaultAccountId={defaultAccountId} />
      )}
    </View>
  )
}

function Start({
  accounts,
  defaultAccountId,
}: {
  accounts: AccountDto[]
  defaultAccountId?: string
}) {
  const history = useQuery(importsQuery)
  const assistant = useModules()('assistant')
  /** Picked by hand: wins over any guess from a file's name. */
  const [picked, setPicked] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const accountId =
    picked ?? firstAccountId(accounts, history.data, defaultAccountId)
  const add = async () => {
    haptic.key()
    setBusy(true)
    try {
      const files = await pickFiles('statements')
      if (files.length > 0)
        await startQueue(files, {
          accounts,
          imports: history.data ?? [],
          picked,
          fallback: accountId,
          assistant,
        })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card style={{ padding: 14, gap: 14 }}>
      <Button
        icon={FileUp}
        label="Ajouter un relevé"
        busy={busy}
        onPress={() => void add()}
      />
      {accounts.length > 1 && (
        <AccountPills
          accounts={accounts}
          value={accountId}
          onChange={setPicked}
        />
      )}
    </Card>
  )
}

const LOOK: Record<
  Queued['kind'],
  { icon: LucideIcon; tone: (theme: Theme) => string; word: string }
> = {
  statement: { icon: Landmark, tone: (t) => t.primary, word: 'Relevé' },
  payslip: { icon: ReceiptEuro, tone: (t) => t.income, word: 'Fiche de paie' },
  unknown: { icon: FileQuestion, tone: (t) => t.amber, word: 'Inconnu' },
  error: { icon: FileWarning, tone: (t) => t.destructive, word: 'Illisible' },
}

function lookOf(item: Queued) {
  const look = LOOK[item.kind]
  return item.kind === 'statement' && !isPdfFile(item.file)
    ? { ...look, icon: FileSpreadsheet, word: 'Export' }
    : look
}

/**
 * The files chosen together, a disc each (#793): done ones ticked, the one
 * open ringed, the rest waiting.
 */
function Strip({ items, at }: { items: readonly Queued[]; at: number }) {
  const theme = useTheme()
  return (
    <View
      accessibilityLabel={`Fichier ${at + 1} sur ${items.length}`}
      accessible
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 5,
      }}
    >
      {items.map((item, index) => {
        const done = index < at
        const look = lookOf(item)
        return (
          <View
            key={index}
            style={{
              borderRadius: 22,
              padding: 2,
              borderWidth: 2,
              borderColor: index === at ? theme.primary : 'transparent',
              opacity: done || index === at ? 1 : 0.5,
            }}
          >
            <Disc
              icon={done ? Check : look.icon}
              color={done ? theme.good : look.tone(theme)}
              size={34}
            />
          </View>
        )
      })}
      <T size={16.5} color={theme.muted} tabular style={{ marginLeft: 4 }}>
        {at + 1} / {items.length}
      </T>
    </View>
  )
}

/** One file of the queue, by what it is. */
function Step({
  item,
  importId,
  accounts,
}: {
  item: Queued
  importId: string | null
  accounts: AccountDto[]
}) {
  const salary = !moduleOff('/salary', useModules())
  if (item.kind === 'statement')
    return <Statement item={item} importId={importId} accounts={accounts} />
  if (item.kind === 'error')
    return (
      <StepCard item={item}>
        <Refusal>{item.message}</Refusal>
      </StepCard>
    )
  return (
    <StepCard
      item={item}
      title={item.kind === 'payslip' ? 'Fiche de paie' : 'Illisible pour Capi'}
    >
      {item.kind === 'payslip' && salary && (
        <Button
          icon={ReceiptEuro}
          label="Lire la fiche"
          onPress={() => openNewPayslip(undefined, item.file)}
        />
      )}
      <KeepPdf
        file={item.file}
        fields={{ kind: 'other', title: pdfTitle(item.file.name, 'Document') }}
      />
    </StepCard>
  )
}

/**
 * A statement of the queue: straight to its preview when its account is
 * known, else « Quel compte ? » with the accounts of its kind.
 */
function Statement({
  item,
  importId,
  accounts,
}: {
  item: Extract<Queued, { kind: 'statement' }>
  importId: string | null
  accounts: AccountDto[]
}) {
  const theme = useTheme()
  const assistant = useModules()('assistant')
  const [accountId, setAccountId] = useState(item.accountId)
  const [failure, setFailure] = useState<string | null>(null)
  // The file is read once, even if the page is drawn again meanwhile.
  const sent = useRef(false)
  useEffect(() => {
    if (!accountId || importId || sent.current) return
    sent.current = true
    previewFile(item.file, accountId, item.statement)
      .then((detail) => {
        queuePreviewed(detail.id)
        openPreview(detail.id)
      })
      .catch((error: unknown) => {
        haptic.refused()
        setFailure(uploadErrorMessage(refusal(error), assistant))
      })
  }, [accountId, importId, item, assistant])
  if (failure)
    return (
      <StepCard item={item}>
        <Refusal>{failure}</Refusal>
      </StepCard>
    )
  if (importId)
    return (
      <StepCard item={item} title="Aperçu en attente" nextLabel="Passer">
        <Button label="Reprendre" onPress={() => openPreview(importId)} />
      </StepCard>
    )
  if (accountId)
    return (
      <Card
        accessibilityLabel="Analyse du fichier"
        style={{ padding: 26, gap: 12, alignItems: 'center' }}
      >
        <ActivityIndicator color={theme.primary} />
        <T weight={600}>Analyse du fichier…</T>
      </Card>
    )
  const ofKind = accounts.filter(
    (account) => !item.accountKind || account.type === item.accountKind,
  )
  return (
    <StepCard item={item} title="Quel compte ?" nextLabel="Passer">
      <AccountPills
        accounts={ofKind.length > 0 ? ofKind : accounts}
        value={null}
        onChange={setAccountId}
      />
    </StepCard>
  )
}

function Refusal({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <T size={16.5} color={theme.destructive}>
      {children}
    </T>
  )
}

/** A file's card: its disc, a word, its name, then « Suivant ». */
function StepCard({
  item,
  title,
  note,
  nextLabel = 'Suivant',
  children,
}: {
  item: Queued
  title?: string
  note?: string
  nextLabel?: string
  children?: ReactNode
}) {
  const theme = useTheme()
  const look = lookOf(item)
  return (
    <Card style={{ padding: 14, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
        <Disc icon={look.icon} color={look.tone(theme)} size={44} />
        <View style={{ flex: 1 }}>
          <T weight={600}>{title ?? look.word}</T>
          <T size={16.5} color={theme.muted} numberOfLines={1}>
            {item.file.name}
          </T>
        </View>
      </View>
      {note && (
        <T size={16.5} color={theme.muted}>
          {note}
        </T>
      )}
      {children}
      <Button
        kind="quiet"
        label={nextLabel}
        onPress={() => {
          haptic.key()
          queueNext()
        }}
      />
    </Card>
  )
}
