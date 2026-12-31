import type { ReactNode, RefObject } from 'react'
import { ScrollView, View } from 'react-native'
import type { TextInputInstance } from 'react-native'
import { signHintOf } from '@capi/shared/manual-entry'
import type { EntryKind } from '@capi/shared/manual-entry'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import type { CategoryDto } from '#/api/types.gen'
import { KindTiles } from '#/categories/KindTiles'
import { AmountSign } from '#/ui/AmountSign'
import { T } from '#/ui/T'
import { AmountField } from './AmountField'
import { CategoryTiles } from './CategoryTiles'
import type { Draft, Shortcut } from './draft'
import type { Entry } from './entry'

/** Money in is a revenue, or a refund told with its category (#1834). */
const MONEY_IN_KINDS: readonly EntryKind[] = ['income', 'expense']

/** What the sign means when it is not the kind's own, or where a transfer goes. */
function hintOf(draft: Draft, entry: Entry): string | null {
  if (entry.transfer) {
    const { account, toAccount } = entry
    return account && toAccount
      ? `De ${account.name} vers ${toAccount.name}`
      : 'Entre mes comptes'
  }
  return signHintOf({
    kind: draft.kind,
    direction: draft.direction,
    transfer: null,
    categoryName: entry.category?.name ?? null,
  })
}

/** The amount's ink: faint until typed, red when « › » found it missing. */
function inkOf(theme: Theme, empty: boolean, tried: boolean): string {
  if (!empty) return theme.foreground
  return tried ? theme.destructive : theme.panelMuted
}

/** One line under the amount; its room stays when it says nothing. */
function Hint({
  text,
  waiting,
  missing,
}: {
  text: string | null
  /** It asks for a category. */
  waiting: boolean
  missing: boolean
}) {
  const theme = useTheme()
  const color = missing
    ? theme.destructive
    : waiting
      ? theme.primary
      : theme.panelMuted
  return (
    <T
      size={15}
      weight={waiting ? 600 : 400}
      color={color}
      numberOfLines={1}
      style={{ textAlign: 'center', marginBottom: 14, opacity: text ? 1 : 0 }}
      accessibilityElementsHidden={!text}
    >
      {text ?? ' '}
    </T>
  )
}

/** The amount on the phone's own keyboard, a category a tap away. */
export function AmountPage({
  draft,
  entry,
  input,
  top,
  shortcuts,
  all,
  showAll,
  tried,
  onChange,
  onPick,
  onFocus,
}: {
  draft: Draft
  entry: Entry
  input: RefObject<TextInputInstance | null>
  /** Over the amount: the kind, or who paid. */
  top: ReactNode
  shortcuts: Shortcut[]
  all: CategoryDto[]
  showAll: boolean
  /** « › » was pressed: what lacks turns red. */
  tried: boolean
  onChange: (change: Partial<Draft>) => void
  /** A category, or null for « Sans catégorie ». */
  onPick: (shortcut: Shortcut | null) => void
  onFocus: () => void
}) {
  const theme = useTheme()
  const color = inkOf(theme, draft.amount === '', tried)
  const size = draft.amount.length > 8 ? 40 : 54
  const waiting = entry.categoryMissing
  const missing = tried && waiting
  return (
    <ScrollView
      keyboardShouldPersistTaps="always"
      contentContainerStyle={{
        paddingHorizontal: 14,
        paddingTop: 18,
        paddingBottom: 200,
      }}
    >
      {top}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 6,
          height: 72,
        }}
      >
        {!entry.transfer && (
          <AmountSign
            direction={draft.direction}
            fixed={entry.payer !== null}
            size={size}
            color={color}
            onToggle={() =>
              onChange({ direction: draft.direction === 'in' ? 'out' : 'in' })
            }
          />
        )}
        <AmountField
          ref={input}
          autoFocus
          label="Montant"
          value={draft.amount}
          size={size}
          color={color}
          onFocus={onFocus}
          onChange={(amount) => onChange({ amount })}
        />
        <T size={size} weight={700} color={color} style={{ marginLeft: 4 }}>
          €
        </T>
      </View>
      <Hint
        text={waiting ? 'Choisis une catégorie' : hintOf(draft, entry)}
        waiting={waiting}
        missing={missing}
      />
      {showAll && draft.direction === 'in' && !entry.transfer && (
        <View style={{ marginBottom: 18 }}>
          <KindTiles
            moneyIn
            kinds={MONEY_IN_KINDS}
            value={draft.kind}
            onChange={(kind) =>
              onChange({ kind, categoryId: null, picked: false })
            }
          />
        </View>
      )}
      <CategoryTiles
        shortcuts={
          showAll
            ? all.map((category) => ({ label: null, category }))
            : shortcuts
        }
        isChosen={({ label, category }) =>
          category.id === draft.categoryId &&
          (showAll || (label ?? '') === draft.label)
        }
        waiting={waiting}
        missing={missing}
        none={
          draft.kind !== 'expense' && (showAll || entry.transfer)
            ? {
                chosen: draft.picked && draft.categoryId === null,
                onPick: () => onPick(null),
              }
            : undefined
        }
        onPick={onPick}
      />
    </ScrollView>
  )
}
