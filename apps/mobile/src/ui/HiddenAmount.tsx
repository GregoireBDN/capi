import { Children, Fragment } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { HIDDEN_AMOUNT } from '@capi/shared/discreet'
import { useTheme } from '#/lib/theme'

/** « Brume douce »: a soft pill, always grey: the colour would tell the side. */
function Mist({ size }: { size: number }) {
  const mist = `${useTheme().muted}66`
  const height = size * 0.6
  return (
    <View
      style={{
        width: size * 2.2,
        height,
        marginHorizontal: size * 0.2,
        borderRadius: height / 2,
        backgroundColor: mist,
        boxShadow: `0 0 ${size * 0.22}px ${size * 0.06}px ${mist}`,
      }}
    />
  )
}

/** The text of a `T`, with a pill wherever an amount is hidden; else null. */
export function hiddenIn(
  children: ReactNode,
  size: number,
): { spoken: string; drawn: ReactNode } | null {
  const parts = Children.toArray(children)
  if (!parts.every((part) => typeof part !== 'object')) return null
  const text = parts.join('')
  if (!text.includes(HIDDEN_AMOUNT)) return null
  const drawn = text.split(HIDDEN_AMOUNT).map((words, i) => (
    <Fragment key={i}>
      {i > 0 && <Mist size={size} />}
      {/* An empty letter keeps the line as tall as the figure was. */}
      {words || '\u200b'}
    </Fragment>
  ))
  return { spoken: text.replaceAll(HIDDEN_AMOUNT, 'montant masqué'), drawn }
}
