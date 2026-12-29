import { Check, Plus, Trash2 } from 'lucide-react-native'
import { Refusal } from '#/settle/Parts'
import type { Act } from '#/settle/act'
import { Button } from '#/ui/Button'

/**
 * The foot of a car's or a trip's panel: why it was refused, « Ajouter » or
 * « Enregistrer », and « Supprimer » for one that exists.
 */
export function SaveKeys({
  act,
  valid,
  save,
  remove,
  said,
}: {
  act: Act
  valid: boolean
  save: () => Promise<unknown>
  /** Deletes the one being edited; none for a new one. */
  remove: (() => Promise<unknown>) | null
  /** The toast's words: « Voiture ajoutée », « modifiée », « supprimée ». */
  said: { added: string; saved: string; removed: string }
}) {
  return (
    <>
      <Refusal error={act.error} />
      <Button
        icon={remove ? Check : Plus}
        label={remove ? 'Enregistrer' : 'Ajouter'}
        busy={act.busy}
        disabled={!valid}
        onPress={() =>
          void act.act(save, () => ({
            text: remove ? said.saved : said.added,
          }))
        }
      />
      {remove && (
        <Button
          kind="danger"
          icon={Trash2}
          label="Supprimer"
          disabled={act.busy}
          onPress={() => void act.act(remove, () => ({ text: said.removed }))}
        />
      )}
    </>
  )
}
