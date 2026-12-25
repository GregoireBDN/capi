import { useLocalSearchParams } from 'expo-router'
import { TripPage } from '#/cars/TripPage'
import { usePanelShare } from '#/cars/use-share'
import { useAct } from '#/settle/act'
import { Sheet } from '#/ui/Sheet'

/** A habitual trip (#964), a half panel: `id`, or a new trip without. */
export default function TripPanel() {
  const params = useLocalSearchParams<{ share: string; id?: string }>()
  const act = useAct()
  const { share, missing } = usePanelShare(params.share)
  const habit = share?.habits.find((row) => row.id === params.id) ?? null
  return (
    <Sheet>
      {share && (habit || !params.id) ? (
        <TripPage share={share} habit={habit} act={act} />
      ) : (
        missing
      )}
    </Sheet>
  )
}
