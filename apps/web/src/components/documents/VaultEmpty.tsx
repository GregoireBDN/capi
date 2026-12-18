import { Button } from '@capi/ui'
import { PlusIcon } from 'lucide-react'
import { VaultDoor } from './VaultDoor'

/**
 * The vault open with nothing in it (the owner, 2026-12-18: « Coffre vide,
 * c'est un peu boring »): the same door, left open on empty lit shelves,
 * and the one way to fill it.
 */
export function VaultEmpty({ onAdd }: { onAdd: () => void }) {
  return (
    <section
      aria-label="Coffre vide"
      className="flex flex-col items-center gap-5 pt-4 text-center"
    >
      <VaultDoor phase="opening" still empty />
      <h2 className="text-lg font-semibold tracking-tight">Coffre vide</h2>
      <Button iconStart={<PlusIcon />} onClick={onAdd}>
        Ajouter un PDF
      </Button>
    </section>
  )
}
