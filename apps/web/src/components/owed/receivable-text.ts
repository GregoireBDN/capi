import type { ReceivableDto } from '#/api/types.gen'

/**
 * What the item is, in a few words (#950: the sheet's one line of context):
 * « Sa part de CAF », « Payé pour vous : Concert ».
 */
export function contextText(item: ReceivableDto): string {
  if (item.direction === 'i_owe' && !item.income) {
    return `Payé pour vous : ${item.label}`
  }
  return `Sa part de ${item.label}`
}
