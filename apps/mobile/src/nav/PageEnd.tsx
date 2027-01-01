import type { ReactNode } from 'react'
import { View } from 'react-native'

/**
 * What a page does now and then (« Modifier le compte »): wide white keys
 * (`Button kind="card"`) at its very end, one under the other, as on the web
 * (#1541). Its sections' keys first, its own last.
 */
export function PageEnd({ children }: { children: ReactNode }) {
  return <View style={{ gap: 10 }}>{children}</View>
}
