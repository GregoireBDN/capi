import { Children, Fragment } from 'react'
import type { ReactNode } from 'react'
import { Text } from 'react-native'
import { coveredText } from '@capi/shared/covered-text'
import type { CoveredNames } from '@capi/shared/covered-text'
import { HIDDEN_AMOUNT } from '@capi/shared/discreet'
import { useTheme } from '#/lib/theme'
import { hiddenInk } from './hidden-ink'

/**
 * « Étoiles »: five stars, a letter that each of the app's faces holds
 * (`scripts/hidden-amount-font.py`). Never a `View`: an iPhone puts it on the
 * line's foot and cuts its shadow to a rectangle. Never a font of its own: an
 * iPhone drew an empty box in its place.
 */
function Stars({ color }: { color: unknown }) {
  const ink = hiddenInk(color, useTheme())
  return (
    <Text style={{ letterSpacing: 0, ...(ink && { color: ink }) }}>
      {HIDDEN_AMOUNT}
    </Text>
  )
}

/** Words with stars wherever an amount is hidden, on a text of `color`. */
const starred = (text: string, color: unknown) =>
  text.split(HIDDEN_AMOUNT).map((words, i) => (
    <Fragment key={i}>
      {i > 0 && <Stars color={color} />}
      {/* An empty letter keeps the line as tall as the figure was. */}
      {words || '\u200b'}
    </Fragment>
  ))

/** The text of a `T`, with stars wherever an amount is hidden; else null. */
export function hiddenIn(
  children: ReactNode,
  color: unknown,
): { spoken: string; drawn: ReactNode } | null {
  const parts = Children.toArray(children)
  if (!parts.every((part) => typeof part !== 'object')) return null
  const text = parts.join('')
  if (!text.includes(HIDDEN_AMOUNT)) return null
  return {
    spoken: text.replaceAll(HIDDEN_AMOUNT, 'montant masqué'),
    drawn: starred(text, color),
  }
}

/** The text of a `T` in a tester's picture (`lib/covering.ts`). */
export function coveredIn(
  children: ReactNode,
  color: unknown,
  names: CoveredNames,
): ReactNode {
  const parts = Children.toArray(children)
  const covered = (text: string) => starred(coveredText(text, names), color)
  if (parts.every((part) => typeof part !== 'object'))
    return covered(parts.join(''))
  // A text in a text covers its own words.
  return parts.map((part, i) =>
    typeof part === 'object' ? (
      part
    ) : (
      <Fragment key={i}>{covered(String(part))}</Fragment>
    ),
  )
}
