import { router } from 'expo-router'
import {
  CalendarDays,
  Euro,
  ListChecks,
  PanelBottom,
  PencilLine,
} from 'lucide-react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { askMonth } from '#/ui/ask-month'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { Shown } from './Frame'

export function Panels() {
  const theme = useTheme()
  const open =
    (
      route:
        | '/galerie/fiche'
        | '/galerie/etapes'
        | '/galerie/montant'
        | '/galerie/soldes',
    ) =>
    () => {
      haptic.open()
      router.push(route)
    }
  return (
    <Shown title="Demi-panneaux">
      <Row
        card
        leading={<Disc icon={PencilLine} color={theme.chart1} />}
        title="Formulaire"
        onPress={open('/galerie/fiche')}
      />
      <Row
        card
        leading={<Disc icon={Euro} color={theme.chart5} />}
        title="Un montant"
        onPress={open('/galerie/montant')}
      />
      <Row
        card
        leading={<Disc icon={ListChecks} color={theme.chart2} />}
        title="Un montant après l’autre"
        onPress={open('/galerie/soldes')}
      />
      <Row
        card
        leading={<Disc icon={PanelBottom} color={theme.chart7} />}
        title="Plusieurs pages"
        onPress={open('/galerie/etapes')}
      />
      <Row
        card
        leading={<Disc icon={CalendarDays} color={theme.chart3} />}
        title="Choix du mois"
        onPress={() =>
          askMonth({
            month: '2026-12',
            current: '2026-12',
            max: '2026-12',
            firstYear: 2025,
            withData: new Set(['2026-11', '2026-12']),
            onPick: () => undefined,
          })
        }
      />
    </Shown>
  )
}
