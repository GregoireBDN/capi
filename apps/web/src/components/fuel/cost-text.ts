/** « 9 cts/km » from tenths of a cent. */
export function costPerKmText(costPerKm: number | null): string | null {
  if (costPerKm === null) return null
  const cents = costPerKm / 10
  return `${cents.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} cts/km`
}
