import type { TransactionDto } from '#/api/types.gen'
import { FillCarRow } from './FillCarRow'
import { OdometerRow } from './OdometerRow'

/** A fuel fill's rows in the editor: « Voiture » (#963), « Compteur » (#965). */
export function FuelFillRows({ item }: { item: TransactionDto }) {
  return (
    <>
      <FillCarRow item={item} />
      <OdometerRow item={item} />
    </>
  )
}
