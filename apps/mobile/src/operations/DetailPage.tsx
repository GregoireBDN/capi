import type { ReactNode } from 'react'
import { PanelPage } from '#/ui/PanelPage'
import { PANEL_ROOM } from '#/ui/PanelTop'

/** An editor's page: its foot clears « Enregistrer » and « Supprimer ». */
export const ROOM = { ...PANEL_ROOM, paddingBottom: 250 }

/** A page of the same panel, opened from a line: ‹ goes back to the editor. */
export function DetailPage({
  title,
  back = 'Retour à l’opération',
  onBack,
  foot,
  children,
}: {
  title: string
  /** What ‹ says to VoiceOver. */
  back?: string
  onBack: () => void
  /** Room left over keys docked on the page. */
  foot?: number
  children: ReactNode
}) {
  return (
    <PanelPage
      title={title}
      back={{ label: back, onPress: onBack }}
      foot={foot}
    >
      {children}
    </PanelPage>
  )
}
