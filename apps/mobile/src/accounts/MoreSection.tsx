import type { ReactNode } from 'react'
import { View } from 'react-native'
import { SectionTitle } from '#/ui/SectionTitle'

/**
 * « Plus d’informations » (#447), what an account has that is read now and
 * then: a card per row (`Row card`), as on the web (the owner, 2026-12-18:
 * « chaque élément a un truc »; #1547).
 */
export function MoreSection({ children }: { children: ReactNode }) {
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Plus d’informations</SectionTitle>
      {children}
    </View>
  )
}
