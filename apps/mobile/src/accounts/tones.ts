import type { GainTone } from '@capi/shared/accounts'
import type { Theme } from '#/lib/theme'

/** The colour of a gain, a loss, or neither. */
export const gainColor = (tone: GainTone, theme: Theme): string =>
  tone === 'good' ? theme.good : tone === 'bad' ? theme.bad : theme.muted
