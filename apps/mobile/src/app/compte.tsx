import {
  createAccountBody,
  initialAccountValues,
  optionOf,
  startSnapshot,
  startsWithBalance,
  updateAccountBody,
  validateAccount,
} from '@capi/shared/account-form'
import type { AccountFormValues } from '@capi/shared/account-form'
import { isInvestmentType } from '@capi/shared/accounts'
import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Keyboard } from 'react-native'
import { ArchivePage } from '#/accounts/editor/ArchivePage'
import { DeletePage, needsFreshSignIn } from '#/accounts/editor/DeletePage'
import { FormPage } from '#/accounts/editor/FormPage'
import { TypePage } from '#/accounts/editor/TypePage'
import {
  accountQuery,
  createAccount,
  deleteAccount,
  saveSnapshot,
  updateAccount,
} from '#/accounts/queries'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

type Page = 'type' | 'form' | 'archive' | 'delete'

/**
 * An account's half panel (#1276): `/compte` makes one, from « Quel
 * compte ? » to its form; `/compte?id=` edits one, and archives or
 * reactivates it, or deletes it for good. Every step is a page of the same panel.
 */
export default function AccountPanel() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  return <Sheet>{id ? <Existing id={id} /> : <Editor />}</Sheet>
}

function Existing({ id }: { id: string }) {
  const account = useQuery(accountQuery(id))
  if (account.data) return <Editor account={account.data} />
  return account.isError ? (
    <LoadError
      error={account.error}
      busy={account.isFetching}
      onRetry={() => void account.refetch()}
    />
  ) : null
}

/** The new account's first value, saved after it; false when it could not. */
async function saveStart(created: AccountDto, values: AccountFormValues) {
  const start = startSnapshot(values, currentDay())
  if (!start) return true
  try {
    await saveSnapshot(created.id, start.date, start.body)
    return true
  } catch {
    return false
  }
}

const createdWords = (created: AccountDto, startSaved: boolean) => {
  if (startSaved) return `Compte « ${created.name} » créé`
  return startsWithBalance(created.type)
    ? `Compte « ${created.name} » créé, sans son solde : ajoute-le depuis sa page`
    : `Compte « ${created.name} » créé, sans sa valeur : ajoute-la depuis sa page`
}

function Editor({ account }: { account?: AccountDto }) {
  const theme = useTheme()
  const today = currentDay()
  const pages: Page[] = account
    ? ['form', 'archive', 'delete']
    : ['type', 'form']
  const [page, setPage] = useState<Page>(pages[0])
  const [values, setValues] = useState(() =>
    initialAccountValues(account, 'checking', today),
  )
  const [touched, setTouched] = useState(false)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stale, setStale] = useState(false)
  const letGo = useUnsaved(touched && !busy)
  const errors = validateAccount(values, today, account === undefined)

  const go = (next: Page) => {
    Keyboard.dismiss()
    setError(null)
    setPage(next)
  }
  const change = (next: Partial<AccountFormValues>) => {
    setTouched(true)
    setValues((before) => ({ ...before, ...next }))
  }
  /** One write, then the panel closes and the pages read again. */
  async function run(
    write: () => Promise<{ text: string; open?: string; stay?: boolean }>,
  ) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const { text, open, stay } = await write()
      haptic.done()
      void refreshAll()
      toast({ text })
      letGo()
      if (!stay) router.back()
      if (open) router.push(`/accounts/${open}`)
    } catch (failure) {
      haptic.refused()
      setStale(needsFreshSignIn(failure))
      setError(saveFailure(failure))
      setBusy(false)
    }
  }
  /** Gone with all it held: the panel closes on Patrimoine, not its page. */
  const remove = () =>
    void run(async () => {
      await deleteAccount(account?.id ?? '')
      router.dismissTo('/accounts')
      return { text: `Compte « ${account?.name} » supprimé`, stay: true }
    })
  const save = () => {
    setTried(true)
    if (Object.keys(errors).length > 0) return haptic.refused()
    void run(async () => {
      if (account) {
        const saved = await updateAccount(
          account.id,
          updateAccountBody(account, values),
        )
        return { text: `Compte « ${saved.name} » enregistré` }
      }
      const created = await createAccount(createAccountBody(values))
      return {
        text: createdWords(created, await saveStart(created, values)),
        // An investment's page is not in the app yet (#1340).
        open: isInvestmentType(created.type) ? undefined : created.id,
      }
    })
  }
  const archive = (archived: boolean) =>
    void run(async () => {
      const saved = await updateAccount(account?.id ?? '', { archived })
      return {
        text: archived
          ? `Compte « ${saved.name} » archivé`
          : `Compte « ${saved.name} » réactivé`,
      }
    })

  const shown = {
    type: (
      <TypePage
        key="type"
        onPick={(type) => {
          // The name follows the type until the owner types one.
          const named = values.name !== optionOf(values.type).defaultName
          setValues((before) => ({
            ...before,
            type,
            name: named ? before.name : optionOf(type).defaultName,
          }))
          go('form')
        }}
      />
    ),
    form: (
      <FormPage
        key="form"
        account={account}
        values={values}
        errors={tried ? errors : {}}
        today={today}
        busy={busy}
        onChange={change}
        onTypes={account ? undefined : () => go('type')}
        onArchive={() => go('archive')}
        onDelete={() => go('delete')}
        onRestore={() => archive(false)}
      />
    ),
    archive: (
      <ArchivePage
        key="archive"
        busy={busy}
        error={error}
        onBack={() => go('form')}
        onArchive={() => archive(true)}
      />
    ),
    delete: account && (
      <DeletePage
        key="delete"
        account={account}
        busy={busy}
        error={error}
        stale={stale}
        onBack={() => go('form')}
        onDelete={remove}
      />
    ),
  }
  return (
    <>
      <PanelPages
        step={pages.indexOf(page)}
        onStep={(step) => setPage(pages[step])}
        locked
      >
        {pages.map((own) => shown[own])}
      </PanelPages>
      {page === 'form' && (
        <SaveDock
          label={account ? 'Enregistrer' : 'Créer le compte'}
          onSave={save}
          busy={busy}
          above={
            error && (
              <T
                size={16}
                weight={500}
                color={theme.destructive}
                accessibilityRole="alert"
                style={{ textAlign: 'center' }}
              >
                {error}
              </T>
            )
          }
        />
      )}
    </>
  )
}
