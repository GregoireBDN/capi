import { splitParts as sharedSplitParts } from '@capi/shared/crypto-portfolio'
import type {
  SplitAsset,
  SplitPalette,
  SplitPart,
} from '@capi/shared/crypto-portfolio'

export { shareText } from '@capi/shared/crypto-portfolio'
export type { SplitPart } from '@capi/shared/crypto-portfolio'

/*
 * The split by asset in the web's colours; the wallet page's other figures
 * are in `@capi/shared/crypto-account`.
 */

/**
 * Colours of the split for the assets without one of their own
 * (`@capi/shared/crypto-colors`), by weight; the rest share `--chart-other`.
 */
export const SPLIT_PALETTE: SplitPalette = {
  parts: [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--chart-3)',
    'var(--chart-4)',
  ],
  last: 'var(--chart-5)',
  other: 'var(--chart-other)',
}

/** The four largest assets, then « Autres », in the web's colours. */
export const splitParts = (assets: readonly SplitAsset[]): SplitPart[] =>
  sharedSplitParts(assets, SPLIT_PALETTE)
