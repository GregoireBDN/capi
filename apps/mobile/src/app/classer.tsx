import { useQuery } from '@tanstack/react-query'
import { Redirect, router } from 'expo-router'
import { useState } from 'react'
import { categoriesQuery } from '#/lib/queries'
import { categoryAsked } from '#/statements/ask-category'
import { CategoryChoice } from '#/statements/CategoryChoice'
import { PanelPage } from '#/ui/PanelPage'
import { Sheet } from '#/ui/Sheet'

/**
 * « Classer dans »: the category of the operations selected in Opérations
 * (`askCategory`). It writes nothing itself: `onPick` does.
 */
export default function ClassIn() {
  const [asked] = useState(categoryAsked)
  const categories = useQuery(categoriesQuery)
  // Nobody asked: a link opened it.
  if (!asked) return <Redirect href="/connexion" />
  return (
    <Sheet>
      <PanelPage title="Classer dans" about={asked.name}>
        <CategoryChoice
          categories={categories.data ?? []}
          kind={asked.kind}
          moneyIn={asked.moneyIn === true}
          value={asked.categoryId}
          onPick={({ id }) => {
            router.back()
            asked.onPick(id)
          }}
        />
      </PanelPage>
    </Sheet>
  )
}
