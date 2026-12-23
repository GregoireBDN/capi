import type { RefObject } from 'react'
import { ScrollView, TextInput, View } from 'react-native'
import type { TextInputInstance } from 'react-native'
import { typedAmount } from '#/lib/money'
import { useTheme } from '#/lib/theme'
import type { CategoryDto } from '#/api/types.gen'
import { face, T } from '#/ui/T'
import { CategoryTiles } from './CategoryTiles'
import type { Draft, Shortcut } from './draft'

/** The amount on the phone's own keyboard, a category a tap away. */
export function AmountPage({
  draft,
  input,
  shortcuts,
  all,
  showAll,
  tried,
  onAmount,
  onPick,
  onFocus,
}: {
  draft: Draft
  input: RefObject<TextInputInstance | null>
  shortcuts: Shortcut[]
  all: CategoryDto[]
  showAll: boolean
  /** « › » was pressed: what lacks turns red. */
  tried: boolean
  onAmount: (amount: string) => void
  onPick: (shortcut: Shortcut) => void
  onFocus: () => void
}) {
  const theme = useTheme()
  const noAmount = draft.amount === ''
  const color =
    tried && noAmount
      ? theme.destructive
      : noAmount
        ? theme.panelMuted
        : theme.foreground
  const size = draft.amount.length > 8 ? 40 : 54
  const figure = { fontFamily: face(700), fontSize: size, color }
  const waiting = draft.categoryId === null
  const missing = tried && waiting
  return (
    <ScrollView
      keyboardShouldPersistTaps="always"
      contentContainerStyle={{
        paddingHorizontal: 14,
        paddingTop: 26,
        paddingBottom: 200,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 10,
          height: 72,
        }}
      >
        <T size={size} weight={700} color={color}>
          −
        </T>
        {/* As wide as its text: a hidden copy sizes the field. */}
        <View>
          <T
            size={size}
            weight={700}
            maxFontSizeMultiplier={1}
            style={{ opacity: 0, paddingHorizontal: 3 }}
          >
            {draft.amount || '0'}
          </T>
          <TextInput
            ref={input}
            autoFocus
            accessibilityLabel="Montant"
            value={draft.amount}
            placeholder="0"
            placeholderTextColor={color}
            keyboardType="decimal-pad"
            maxFontSizeMultiplier={1}
            selectionColor={theme.primary}
            onFocus={onFocus}
            onChangeText={(text) => {
              const next = typedAmount(text)
              if (next !== null) onAmount(next)
            }}
            style={[
              figure,
              {
                position: 'absolute',
                top: 0,
                right: -6,
                bottom: 0,
                left: -6,
                padding: 0,
                textAlign: 'center',
                letterSpacing: size * -0.022,
              },
            ]}
          />
        </View>
        <T size={size} weight={700} color={color}>
          €
        </T>
      </View>
      <T
        size={15}
        weight={600}
        color={missing ? theme.destructive : theme.primary}
        style={{
          textAlign: 'center',
          marginBottom: 14,
          opacity: waiting ? 1 : 0,
        }}
        accessibilityElementsHidden={!waiting}
      >
        Choisis une catégorie
      </T>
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
        onPick={onPick}
      />
    </ScrollView>
  )
}
