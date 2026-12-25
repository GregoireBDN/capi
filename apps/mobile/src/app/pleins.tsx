import { toggledCategories } from '@capi/shared/fuel'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { change } from '#/cars/change'
import { FillChoice } from '#/cars/FillChoice'
import { updateFuelShare } from '#/cars/queries'
import { usePanelShare } from '#/cars/use-share'
import { FirstPage } from '#/settle/Parts'
import { Sheet } from '#/ui/Sheet'

/**
 * « Pleins » (#963), a half panel: the categories whose expenses fill the
 * pot, each saved at its tap. A pot keeps one at least.
 */
export default function Fills() {
  const params = useLocalSearchParams<{ share: string }>()
  const { share, missing } = usePanelShare(params.share)
  const [touched, setTouched] = useState<string[] | null>(null)
  if (!share) return <Sheet>{missing}</Sheet>
  const chosen = touched ?? share.categoryIds
  return (
    <Sheet>
      <FirstPage title="Pleins">
        <FillChoice
          chosen={chosen}
          onToggle={(id) => {
            const next = toggledCategories(chosen, id)
            if (!next) return
            setTouched(next)
            void change(
              () => updateFuelShare(share.id, { categoryIds: next }),
              () => setTouched(null),
            )
          }}
        />
      </FirstPage>
    </Sheet>
  )
}
