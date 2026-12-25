import { useLocalSearchParams } from 'expo-router'
import { CarPage } from '#/cars/CarPage'
import { usePanelShare } from '#/cars/use-share'
import { useAct } from '#/settle/act'
import { Sheet } from '#/ui/Sheet'

/** A car of the fuel share (#963), a half panel: `id`, or a new car without. */
export default function CarPanel() {
  const params = useLocalSearchParams<{ share: string; id?: string }>()
  const act = useAct()
  const { share, missing } = usePanelShare(params.share)
  const car = share?.cars.find((row) => row.id === params.id) ?? null
  return (
    <Sheet>
      {share && (car || !params.id) ? (
        <CarPage share={share} car={car} act={act} />
      ) : (
        missing
      )}
    </Sheet>
  )
}
