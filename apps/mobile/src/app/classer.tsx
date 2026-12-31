import { pickableCategories } from '@capi/shared/categories'
import { useQuery } from '@tanstack/react-query'
import { Redirect, router } from 'expo-router'
import { useState } from 'react'
import { KindTiles } from '#/categories/KindTiles'
import { categoryIcon } from '#/lib/icons'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { categoryAsked } from '#/statements/ask-category'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { Sheet } from '#/ui/Sheet'
import { PanelPage } from '#/ui/PanelPage'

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
      <PanelPage title="Classer dans" about={asked.name}>
        <KindTiles
          moneyIn={asked.moneyIn === true}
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
      </PanelPage>
    </Sheet>
  )
}
