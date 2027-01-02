import type { ComponentType } from 'react'
import { Calendars, Curves } from './Charts'
import { Buttons, Choosing, Fields, Lock } from './Controls'
import { Amounts, Colours } from './Figures'
import { Holdings } from './Holdings'
import { Bars, Rows, Sorting } from './Lists'
import { Navigation } from './Navigation'
import { OpeningExample } from './Opening'
import { Panels } from './Panels'
import { Questions } from './Questions'
import { Empties, Errors, Messages } from './States'

/** The pages of the gallery, by their address. */
export const PARTS: Record<string, { title: string; Part: ComponentType }> = {
  couleurs: { title: 'Couleurs', Part: Colours },
  montants: { title: 'Montants', Part: Amounts },
  lignes: { title: 'Lignes', Part: Rows },
  barres: { title: 'Barres', Part: Bars },
  ordre: { title: 'Ordre', Part: Sorting },
  titres: { title: 'Titres', Part: Holdings },
  boutons: { title: 'Boutons', Part: Buttons },
  choix: { title: 'Choix', Part: Choosing },
  champs: { title: 'Champs', Part: Fields },
  verrou: { title: 'Verrou', Part: Lock },
  vides: { title: 'Vides', Part: Empties },
  erreurs: { title: 'Erreurs', Part: Errors },
  messages: { title: 'Messages', Part: Messages },
  questions: { title: 'Questions', Part: Questions },
  ouverture: { title: 'Ouverture', Part: OpeningExample },
  courbes: { title: 'Courbes', Part: Curves },
  calendrier: { title: 'Calendrier', Part: Calendars },
  navigation: { title: 'Navigation', Part: Navigation },
  panneaux: { title: 'Panneaux', Part: Panels },
}
