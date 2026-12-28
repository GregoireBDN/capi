import {
  ArrowRightLeft,
  CalendarSync,
  ChartPie,
  House,
  LayoutGrid,
  UsersRound,
} from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { CountBadge } from '#/ui/CountBadge'
import { NavRow } from '#/ui/NavRow'
import { TabBar } from '#/ui/TabBar'
import { Shown } from './Frame'

const nothing = () => undefined

const PLACES = [
  { key: 'home', label: 'Accueil', icon: House },
  { key: 'budget', label: 'Budget', icon: ChartPie },
  {
    key: 'list',
    label: 'Opérations',
    icon: ArrowRightLeft,
    count: 7,
    countLabel: 'à revoir',
  },
  {
    key: 'menu',
    label: 'Menu',
    icon: LayoutGrid,
    count: 128,
    countLabel: 'à faire',
  },
]

export function Navigation() {
  const [current, setCurrent] = useState('home')
  return (
    <>
      <Shown title="Barre d’onglets">
        <View style={{ height: 80, marginHorizontal: -20 }}>
          <TabBar
            places={PLACES}
            current={current}
            safeBottom={0}
            onPlace={setCurrent}
            onAdd={nothing}
          />
        </View>
      </Shown>
      <Shown title="Lignes du menu">
        <View style={{ gap: 10 }}>
          <NavRow
            icon={CalendarSync}
            label="Abonnements"
            tone="chart2"
            onPress={nothing}
          />
          <NavRow
            icon={UsersRound}
            label="Dépenses partagées"
            tone="chart5"
            dot="on me doit de l’argent"
            onPress={nothing}
          />
        </View>
      </Shown>
      <Shown title="Compteurs">
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <CountBadge value={1} />
          <CountBadge value={42} />
          <CountBadge value={128} />
        </View>
      </Shown>
    </>
  )
}
