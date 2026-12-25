/** The palette colour of the n-th line (largest first), like a chart series. */
export function lineColor(index: number): string {
  return `var(--chart-${(index % 8) + 1})`
}

export {
  lineShare,
  linesStatus,
  shortName,
  tickerOf,
} from '@capi/shared/positions'
