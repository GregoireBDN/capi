import { LARGE_AMOUNT_CENTS } from '@capi/shared/amounts'
import { currentDay } from '@capi/shared/calendar'
import { fixLineErrorMessage } from '@capi/shared/import-errors'
import {
  FIXED_LABEL_MAX,
  lineFixBody,
  lineFixErrors,
  startLineFix,
} from '@capi/shared/import-lines'
import type { FixField, LineFixDraft } from '@capi/shared/import-lines'
import { Redirect, router } from 'expo-router'
import { CalendarDays, PenLine, Wallet } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { DayRow } from '#/accounts/editor/DayRow'
import { AmountField } from '#/add/AmountField'
import { SignSwitch } from '#/amount/SignSwitch'
import { typedText } from '#/lib/typed-text'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { lineAsked } from '#/statements/ask-line'
import { fixLine, refusal, unfixLine } from '#/statements/queries'
import { Card } from '#/ui/Card'
import { SaveDock } from '#/ui/KeyboardDock'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'

/**
 * A line of a statement typed by hand (#433, #1504), a half panel opened
 * from the preview (`askLine`): its amount and sign, its day, its label
 * and, when the file has one, its balance, each over what the file holds
 * (in red where the line was blamed, until it is changed). « Vérifier »
 * sends it to the API, which checks the whole file again; nothing is
 * imported before the preview's main key. A line already typed can be left
 * out again.
 */
export default function StatementLine() {
  const theme = useTheme()
  const [asked] = useState(lineAsked)
  const [draft, setDraft] = useState(() => startLineFix(asked?.initial ?? null))
  const [changed, setChanged] = useState<ReadonlySet<FixField>>(new Set())
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState<'fix' | 'unfix' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const letGo = useUnsaved(changed.size > 0 && sending === null)
  // Nobody asked: a link opened it.
  if (!asked) return <Redirect href="/connexion" />
  const { importId, lineNumber, fileValues } = asked
  const errors = lineFixErrors(draft)
  const set = (field: FixField, patch: Partial<LineFixDraft>) => {
    setDraft((before) => ({ ...before, ...patch }))
    setChanged((before) => new Set(before).add(field))
    setError(null)
  }
  /** What the file holds for a field: red while blamed and untouched. */
  const fromFile = (field: FixField) => {
    const bad = (fileValues?.bad.has(field) ?? false) && !changed.has(field)
    const value = fileValues?.values[field]
    if (value === undefined && !bad) return { bad, words: undefined }
    return {
      bad,
      words: `${bad ? 'Dans le fichier' : 'Fichier'} : ${value ?? 'vide'}`,
    }
  }
  /** Under a field: what it lacks once tried, else what the file holds. */
  const under = (field: FixField, lacks: string | null = null) => {
    const { bad, words } = fromFile(field)
    if (tried && lacks) return { error: lacks }
    return bad ? { error: words } : { hint: words }
  }

  async function send(kind: 'fix' | 'unfix') {
    if (sending) return
    const body = lineFixBody(draft, asked!.initial)
    if (kind === 'fix' && !body) {
      haptic.refused()
      return setTried(true)
    }
    setSending(kind)
    setError(null)
    try {
      await (kind === 'fix' && body
        ? fixLine(importId, lineNumber, body)
        : unfixLine(importId, lineNumber))
      haptic.done()
      letGo()
      router.back()
    } catch (failure) {
      haptic.refused()
      setError(fixLineErrorMessage(refusal(failure)))
      setSending(null)
    }
  }

  const amount = under('amount', errors.amount)
  const day = under('date', errors.date)
  // Filled, the field no longer says what it is.
  const balance = Object.fromEntries(
    Object.entries(under('balance')).map(([kind, words]) => [
      kind,
      words ? `Solde après · ${words}` : 'Solde après',
    ]),
  )
  return (
    <Sheet>
      <ScrollView
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          padding: 18,
          paddingTop: 30,
          paddingBottom: 220,
          gap: 16,
        }}
      >
        <View style={{ gap: 4 }}>
          <T size={22} weight={600} accessibilityRole="header">
            Ligne {lineNumber}
          </T>
          <T size={16.5} color={theme.muted}>
            {asked.sentence ?? 'Saisie à la main'}
          </T>
        </View>
        <View style={{ gap: 4 }}>
          <View
            style={{
              gap: 10,
              paddingVertical: 8,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <SignSwitch
              onPage
              label="Sortie d’argent"
              sign={draft.amount.sign}
              onTurn={(sign) =>
                set('amount', { amount: { ...draft.amount, sign } })
              }
            />
            <AmountField
              label="Montant"
              value={draft.amount.amount}
              onChange={(typed) =>
                set('amount', { amount: { ...draft.amount, amount: typed } })
              }
              size={48}
              color={amount.error ? theme.destructive : theme.foreground}
              maxCents={LARGE_AMOUNT_CENTS}
            />
            <T
              size={48}
              weight={700}
              color={theme.muted}
              maxFontSizeMultiplier={1}
            >
              €
            </T>
          </View>
          <Under {...amount} centred />
        </View>
        <View style={{ gap: 6 }}>
          <Card style={{ paddingHorizontal: 14 }}>
            <DayRow
              icon={CalendarDays}
              color={day.error ? theme.destructive : theme.chart1}
              label="Date"
              value={draft.date}
              none="À choisir"
              today={currentDay()}
              onChange={(date) => set('date', { date })}
            />
          </Card>
          <Under {...day} />
        </View>
        <TextField
          icon={PenLine}
          label="Libellé"
          value={draft.label}
          maxLength={FIXED_LABEL_MAX}
          returnKeyType="done"
          onChange={(label) => set('label', { label })}
          {...under('label', errors.label)}
        />
        {asked.withBalance && (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <SignSwitch
              onPage
              sign={draft.balance.sign}
              onTurn={(sign) =>
                set('balance', { balance: { ...draft.balance, sign } })
              }
            />
            <View style={{ flex: 1 }}>
              <TextField
                icon={Wallet}
                label="Solde après (facultatif)"
                value={draft.balance.amount}
                keyboardType="decimal-pad"
                onChange={(text) => {
                  const typed = typedText(text, LARGE_AMOUNT_CENTS)
                  if (typed !== null)
                    set('balance', {
                      balance: { ...draft.balance, amount: typed },
                    })
                }}
                {...balance}
              />
            </View>
          </View>
        )}
      </ScrollView>
      <SaveDock
        label="Vérifier"
        onSave={() => void send('fix')}
        onDelete={asked.typed ? () => void send('unfix') : undefined}
        deleteLabel="Laisser de côté"
        busy={sending === 'fix'}
        disabled={sending !== null}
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
    </Sheet>
  )
}

/** Under a field that has no line of its own for it. */
function Under({
  hint,
  error,
  centred = false,
}: {
  hint?: string
  error?: string
  centred?: boolean
}) {
  const theme = useTheme()
  const words = error ?? hint
  if (!words) return null
  return (
    <T
      size={15}
      weight={error ? 500 : 400}
      color={error ? theme.destructive : theme.muted}
      accessibilityRole={error ? 'alert' : undefined}
      style={centred ? { textAlign: 'center' } : { paddingLeft: 16 }}
    >
      {words}
    </T>
  )
}
