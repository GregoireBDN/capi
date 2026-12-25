import { pickableCategories } from '@capi/shared/categories'
import { KIND_LABELS, TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import { useQuery } from '@tanstack/react-query'
import { Redirect, router } from 'expo-router'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { categoryIcon } from '#/lib/icons'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { categoryAsked } from '#/statements/ask-category'
import { Card } from '#/ui/Card'
import { ChoiceRows, ChoiceTiles } from '#/ui/Choices'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * « Classer dans »: the category of a line of a statement's preview
 * (`askCategory`). Nothing is written: the choice goes with « Valider ».
 */
export default function ClassIn() {
  const theme = useTheme()
  const [asked] = useState(categoryAsked)
  const categories = useQuery(categoriesQuery)
  const [kind, setKind] = useState(asked?.kind ?? 'expense')
  // Nobody asked: a link opened it.
  if (!asked) return <Redirect href="/connexion" />
  const offered = pickableCategories(
    categories.data ?? [],
    asked.categoryId ?? '',
  ).filter((category) => category.kind === kind)
  return (
    <Sheet>
      <ScrollView
        contentContainerStyle={{
          padding: 18,
          paddingTop: 30,
          paddingBottom: 60,
          gap: 16,
        }}
      >
        <View>
          <T size={22} weight={600} accessibilityRole="header">
            Classer dans
          </T>
          <T size={16.5} color={theme.muted} numberOfLines={1}>
            {asked.name}
          </T>
        </View>
        <ChoiceTiles
          options={TRANSACTION_KINDS.map((value) => ({
            value,
            label: KIND_LABELS[value],
          }))}
          value={kind}
          onChange={setKind}
        />
        <Card style={{ padding: 7 }}>
          <ChoiceRows
            value={asked.categoryId}
            onChange={(categoryId) => {
              router.back()
              asked.onPick(categoryId)
            }}
            options={offered.map(({ id, name, icon, color }) => ({
              value: id,
              label: name,
              icon: categoryIcon(icon),
              color: color ?? theme.muted,
            }))}
          />
        </Card>
      </ScrollView>
    </Sheet>
  )
}
