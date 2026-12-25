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
import { CalendarDays, FileText, Landmark, PenLine } from 'lucide-react-native'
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
import { takesImports } from '#/statements/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows, ChoiceTiles } from '#/ui/Choices'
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
 * month, « Voir le PDF » and « Supprimer ». The account and the month are
 * pages of the same panel (#1285).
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

interface Fields {
  title: string
  kind: DocumentKind
  accountId: string
  month: string
}

/** What the form opens on: the document's own, or a new file's guesses. */
function firstFields(target: Target, accounts: AccountDto[]): Fields {
  if ('doc' in target) {
    const { doc } = target
    return {
      title: doc.title,
      kind: doc.kind,
      accountId: doc.accountId ?? '',
      month: documentMonth(doc),
    }
  }
  return {
    title: pdfTitle(target.file.name, 'Document'),
    kind: target.kind ?? 'bank_statement',
    accountId: accounts.at(0)?.id ?? '',
    month: currentMonth(),
  }
}

/**
 * Attached where it was made: a receipt keeps its kind and its operation
 * (#889), a cancellation proof its subscription (#948): only its name.
 */
const isAttached = (target: Target): boolean =>
  'doc' in target &&
  (target.doc.kind === 'receipt' || target.doc.kind === 'cancellation')

/** Files the PDF or saves the document; answers what the toast says. */
async function sendDocument(target: Target, fields: Fields): Promise<string> {
  const title = fields.title.trim()
  const place = documentPlace(fields.kind, fields.accountId, fields.month)
  if ('doc' in target) {
    await updateDocument(
      target.doc.id,
      isAttached(target) ? { title } : { title, kind: fields.kind, ...place },
    )
    return 'Enregistré'
  }
  const filed = await fileInVault(target.file, {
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

/** One save or delete at a time; the panel closes on what it answers. */
function usePanelWork(letGo: () => void) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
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
  return { busy, failure, run }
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
  const doc = 'doc' in target ? target.doc : null
  const [first] = useState(() => firstFields(target, accounts))
  const [fields, setFields] = useState(first)
  const [step, setStep] = useState(0)
  const [detail, setDetail] = useState<'month' | 'account'>('month')
  const open = (next: 'month' | 'account') => {
    haptic.key()
    setDetail(next)
    setStep(1)
  }
  const change = (next: Partial<Fields>) =>
    setFields((now) => ({ ...now, ...next }))
  const changed = (Object.keys(first) as (keyof Fields)[]).some(
    (key) => first[key] !== fields[key],
  )
  const letGo = useUnsaved(doc ? changed : true)
  const { busy, failure, run } = usePanelWork(letGo)

  const remove = (id: string) => {
    const go = () =>
      void run(async () => {
        await removeDocument(id)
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
  const view = (id: string) => {
    haptic.open()
    letGo()
    // The panel leaves before the page comes: never one over it.
    router.back()
    router.push(`/documents/${id}`)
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
              label={
                doc.mediaType === 'application/pdf'
                  ? 'Voir le PDF'
                  : 'Voir la photo'
              }
              onPress={() => view(doc.id)}
            />
          )}
          <FieldCards
            fields={fields}
            accounts={accounts}
            attached={isAttached(target)}
            onChange={change}
            onOpen={open}
          />
        </PanelPage>
        <PanelPage
          title={detail === 'month' ? 'Mois' : 'Compte'}
          back={{ label: 'Retour au document', onPress: () => setStep(0) }}
        >
          {detail === 'month' ? (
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
          ) : (
            <Card style={{ padding: 6 }}>
              <ChoiceRows
                options={accounts.map(({ id, name }) => ({
                  value: id,
                  label: name,
                  icon: Landmark,
                }))}
                value={fields.accountId}
                onChange={(accountId) => {
                  change({ accountId })
                  setStep(0)
                }}
              />
            </Card>
          )}
        </PanelPage>
      </PanelPages>
      {step === 0 && (
        <SaveDock
          label={doc ? 'Enregistrer' : 'Ranger'}
          busy={busy}
          disabled={!fields.title.trim()}
          onSave={() => void run(() => sendDocument(target, fields))}
          onDelete={doc ? () => remove(doc.id) : undefined}
          above={<PanelNote>{failure}</PanelNote>}
        />
      )}
    </>
  )
}

/** The name, the kind's tiles, then a statement's account and the month. */
function FieldCards({
  fields,
  accounts,
  attached,
  onChange,
  onOpen,
}: {
  fields: Fields
  accounts: AccountDto[]
  attached: boolean
  onChange: (next: Partial<Fields>) => void
  onOpen: (page: 'month' | 'account') => void
}) {
  const theme = useTheme()
  const account = accounts.find(({ id }) => id === fields.accountId)
  return (
    <>
      <Card style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
        <TextRow
          icon={PenLine}
          color={theme[KIND_LOOK[fields.kind].tone]}
          label="Nom"
          value={fields.title}
          maxLength={TITLE_MAX}
          onChange={(title) => onChange({ title })}
        />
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
          onChange={(kind) => onChange({ kind })}
        />
      )}
      {!attached && (
        <Card style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
          {fields.kind === 'bank_statement' && account && (
            <ValueRow
              icon={Landmark}
              color={theme.chart1}
              label="Compte"
              value={account.name}
              onPress={() => onOpen('account')}
            />
          )}
          <ValueRow
            icon={CalendarDays}
            color={theme.chart7}
            label="Mois"
            value={formatMonth(fields.month)}
            onPress={() => onOpen('month')}
          />
        </Card>
      )}
    </>
  )
}
