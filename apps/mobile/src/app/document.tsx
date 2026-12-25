import { currentMonth, formatMonth } from '@capi/shared/calendar'
import {
  documentErrorMessage,
  documentMonth,
  documentPlace,
  FILED_KINDS,
  KIND_NAMES,
} from '@capi/shared/documents'
import type { DocumentKind } from '@capi/shared/documents'
import { pdfTitle } from '@capi/shared/import-preview'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { CalendarDays, FileText, PenLine } from 'lucide-react-native'
import { useState } from 'react'
import { Alert, Platform } from 'react-native'
import { fileInVault } from '#/add/queries'
import type { AccountDto, DocumentDto } from '#/api/types.gen'
import { PanelPage } from '#/budget/PanelPage'
import { filingAsked } from '#/documents/ask'
import { KIND_LOOK } from '#/documents/kinds'
import {
  afterVault,
  documentsQuery,
  removeDocument,
  updateDocument,
} from '#/documents/queries'
import { PanelNote } from '#/envelopes/PanelNote'
import { haptic } from '#/lib/haptics'
import type { PickedFile } from '#/lib/pick-files'
import { accountsQuery } from '#/lib/queries'
import { refusal } from '#/lib/refusal'
import { useTheme } from '#/lib/theme'
import { AccountPills } from '#/statements/AccountPills'
import { takesImports } from '#/statements/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { SaveDock } from '#/ui/KeyboardDock'
import { MonthPicker } from '#/ui/Months'
import { PanelPages } from '#/ui/PanelPages'
import { TextRow, ValueRow } from '#/ui/SettingRow'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { toast } from '#/ui/Toast'

const TITLE_MAX = 120

type Target = { file: PickedFile; kind?: DocumentKind } | { doc: DocumentDto }

/**
 * A document of the vault (#789), one half panel: filing a PDF just chosen
 * (« Ranger le PDF »), or `?id=`, a document's name, kind, account and
 * month, « Voir le PDF » and « Supprimer ». The month is a page of the same
 * panel.
 */
export default function DocumentPanel() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const [asked] = useState(filingAsked)
  const documents = useQuery({ ...documentsQuery, enabled: !!id })
  const accounts = useQuery(accountsQuery)
  const doc = id ? documents.data?.find((each) => each.id === id) : undefined
  const target: Target | undefined = doc
    ? { doc }
    : id
      ? undefined
      : (asked ?? undefined)
  return (
    <Sheet>
      {target && accounts.data ? (
        <Form
          target={target}
          accounts={accounts.data.filter(takesImports)}
          months={
            new Set((documents.data ?? []).map((each) => documentMonth(each)))
          }
        />
      ) : (
        (documents.data || documents.isError || !id) && (
          <PanelPage title="Document introuvable">{null}</PanelPage>
        )
      )}
    </Sheet>
  )
}

function Form({
  target,
  accounts,
  months,
}: {
  target: Target
  accounts: AccountDto[]
  months: ReadonlySet<string>
}) {
  const theme = useTheme()
  const doc = 'doc' in target ? target.doc : null
  const first = {
    title: doc
      ? doc.title
      : pdfTitle((target as { file: PickedFile }).file.name, 'Document'),
    kind: doc
      ? doc.kind
      : ('kind' in target && target.kind) || 'bank_statement',
    accountId: doc ? (doc.accountId ?? '') : (accounts[0]?.id ?? ''),
    month: doc ? documentMonth(doc) : currentMonth(),
  }
  const [fields, setFields] = useState(first)
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const change = (next: Partial<typeof first>) =>
    setFields((now) => ({ ...now, ...next }))
  const changed = (Object.keys(first) as (keyof typeof first)[]).some(
    (key) => first[key] !== fields[key],
  )
  const letGo = useUnsaved(doc ? changed : true)
  // Attached where it was made: a receipt keeps its kind and its operation
  // (#889), a cancellation proof its subscription (#948): only its name.
  const attached = doc?.kind === 'receipt' || doc?.kind === 'cancellation'
  const photo = doc !== null && doc.mediaType !== 'application/pdf'
  const title = fields.title.trim()

  const send = async (): Promise<string> => {
    const place = documentPlace(fields.kind, fields.accountId, fields.month)
    if (doc) {
      await updateDocument(
        doc.id,
        attached ? { title } : { title, kind: fields.kind, ...place },
      )
      return 'Enregistré'
    }
    const filed = await fileInVault((target as { file: PickedFile }).file, {
      kind: fields.kind,
      title,
      ...(place.accountId && { accountId: place.accountId }),
      ...(place.periodStart &&
        place.periodEnd && {
          periodStart: place.periodStart,
          periodEnd: place.periodEnd,
        }),
    })
    await afterVault()
    return filed.duplicate ? 'Déjà dans le coffre' : 'Rangé dans le coffre'
  }
  const run = async (work: () => Promise<string>) => {
    if (busy) return
    setBusy(true)
    setFailure(undefined)
    try {
      const done = await work()
      haptic.done()
      toast({ text: done })
      letGo()
      router.back()
    } catch (error) {
      haptic.refused()
      setFailure(documentErrorMessage(refusal(error)))
      setBusy(false)
    }
  }
  const remove = () => {
    if (!doc) return
    const go = () =>
      void run(async () => {
        await removeDocument(doc.id)
        return 'Document supprimé'
      })
    // A browser has no such question: that build is for screenshots only.
    if (Platform.OS === 'web') return go()
    haptic.key()
    Alert.alert('Supprimer ce document ?', 'Il quitte le coffre pour de bon.', [
      { text: 'Garder', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: go },
    ])
  }
  const view = () => {
    if (!doc) return
    haptic.open()
    letGo()
    // The panel leaves before the page comes: never one over it.
    router.back()
    router.push(`/documents/${doc.id}`)
  }

  return (
    <>
      <PanelPages step={step} onStep={setStep}>
        <PanelPage
          title={doc ? 'Document' : 'Ranger le PDF'}
          foot={doc ? 230 : 150}
        >
          {doc && (
            <Button
              kind="quiet"
              icon={FileText}
              label={photo ? 'Voir la photo' : 'Voir le PDF'}
              onPress={view}
            />
          )}
          <Card style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
            <TextRow
              icon={PenLine}
              color={theme[KIND_LOOK[fields.kind].tone]}
              label="Nom"
              value={fields.title}
              maxLength={TITLE_MAX}
              onChange={(next) => change({ title: next })}
            />
            {!attached && (
              <ValueRow
                icon={CalendarDays}
                color={theme.chart7}
                label="Mois"
                value={formatMonth(fields.month)}
                onPress={() => {
                  haptic.key()
                  setStep(1)
                }}
              />
            )}
          </Card>
          {!attached && (
            <ChoiceTiles
              options={FILED_KINDS.map((kind) => ({
                value: kind,
                label: KIND_NAMES[kind].one,
                icon: KIND_LOOK[kind].icon,
                color: theme[KIND_LOOK[kind].tone],
              }))}
              value={fields.kind}
              onChange={(kind) => change({ kind })}
            />
          )}
          {!attached &&
            fields.kind === 'bank_statement' &&
            accounts.length > 0 && (
              <AccountPills
                accounts={accounts}
                value={fields.accountId}
                onChange={(accountId) => change({ accountId })}
              />
            )}
        </PanelPage>
        <PanelPage
          title="Mois"
          back={{ label: 'Retour au document', onPress: () => setStep(0) }}
        >
          <MonthPicker
            month={fields.month}
            current={currentMonth()}
            max={currentMonth()}
            firstYear={Number(currentMonth().slice(0, 4)) - 15}
            withData={months}
            onPick={(month) => {
              change({ month })
              setStep(0)
            }}
          />
        </PanelPage>
      </PanelPages>
      {step === 0 && (
        <SaveDock
          label={doc ? 'Enregistrer' : 'Ranger'}
          busy={busy}
          disabled={!title}
          onSave={() => void run(send)}
          onDelete={doc ? remove : undefined}
          above={<PanelNote>{failure}</PanelNote>}
        />
      )}
    </>
  )
}
