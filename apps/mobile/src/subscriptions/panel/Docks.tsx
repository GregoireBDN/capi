import { BadgeCheck, Ban, Check } from 'lucide-react-native'
import { PanelNote } from '#/ui/PanelNote'
import { Button } from '#/ui/Button'
import { KeyboardDock, SaveDock } from '#/ui/KeyboardDock'
import type { ItemShare } from './use-share'

/** Under the editor: « Enregistrer », and « Confirmer » on a detected one. */
export function EditorDock({
  sending,
  changed,
  invalid,
  onSave,
  onConfirm,
}: {
  /** What is being sent; null, nothing. */
  sending: string | null
  changed: boolean
  invalid: boolean
  onSave: () => void
  /** Undefined once it is confirmed. */
  onConfirm: (() => void) | undefined
}) {
  const stuck = invalid || sending !== null
  return (
    <KeyboardDock>
      <Button
        icon={Check}
        label="Enregistrer"
        busy={sending === 'save'}
        disabled={stuck || !changed}
        onPress={onSave}
      />
      {onConfirm && (
        <Button
          kind="quiet"
          icon={BadgeCheck}
          label="Confirmer"
          busy={sending === 'confirm'}
          disabled={stuck}
          onPress={onConfirm}
        />
      )}
    </KeyboardDock>
  )
}

/** Under « Partager » (#1879): « Enregistrer », « Ne plus partager ». */
export function ShareDock({
  share,
  sending,
  error,
  onSend,
}: {
  share: ItemShare
  sending: string | null
  error: string | null
  onSend: (kind: 'share' | 'unshare', run: ItemShare['save']) => void
}) {
  const { ready, save, stop } = share
  return (
    <SaveDock
      busy={sending === 'share'}
      disabled={!ready || sending !== null}
      onSave={() => onSend('share', save)}
      deleteLabel="Ne plus partager"
      deleteIcon={Ban}
      onDelete={stop && (() => onSend('unshare', stop))}
      above={<PanelNote>{error}</PanelNote>}
    />
  )
}
