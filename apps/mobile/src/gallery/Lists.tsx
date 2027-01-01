import {
  ArrowLeftRight,
  Car,
  House,
  Landmark,
  ShoppingCart,
  Wallet,
  Zap,
} from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { MergePair } from '#/merge/MergePair'
import { AddPill } from '#/ui/AddPill'
import { Amount } from '#/ui/Amount'
import { BankDisc } from '#/ui/BankDisc'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Legend } from '#/ui/Legend'
import { Meter, MeterBackdrop } from '#/ui/Meter'
import { PalePill } from '#/ui/PalePill'
import { AnswerKeys, PILE_LINE, PileCard, PileWords } from '#/ui/Pile'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { KeyedSortList } from '#/ui/KeyedSortList'
import { moved } from '#/ui/SortList'
import { SplitBar } from '#/ui/SplitBar'
import { T } from '#/ui/T'
import { Shown } from './Frame'

const nothing = () => undefined

const DOUBLE = {
  id: 'double',
  name: 'Assurance du logement',
  bookingDate: '2026-11-10',
  amountCents: -1_850,
  categoryColor: null,
  categoryIcon: 'house',
}

export function Rows() {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Shown title="Dans une carte">
        <Card style={{ paddingVertical: 6 }}>
          <Row
            leading={<Disc icon={ShoppingCart} color={theme.chart2} />}
            title="Courses"
            subtitle="Aujourd’hui"
            amount={<Amount cents={-6_420} />}
            onPress={nothing}
          />
          <Row
            leading={<Disc monogram="Netflix" color={theme.chart8} solid />}
            title="Netflix"
            subtitle="le 27 déc."
            amount={<Amount cents={-1_499} />}
            note="+1 €"
            onPress={nothing}
          />
          <Row
            leading={<Disc icon={House} color={theme.chart1} />}
            title="Assurance de l’appartement et de la cave du bas"
            subtitle="tous les 3 mois, jusqu’en décembre 2027"
            amount={<Amount cents={-1_284_000} />}
          />
        </Card>
      </Shown>
      <Shown title="Une opération en double">
        <MergePair
          expected={DOUBLE}
          bank={{ ...DOUBLE, bookingDate: '2026-11-09' }}
          onMerge={nothing}
        />
      </Shown>
      <Shown title="Une banque, et « Ajouter »">
        <Card
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 11,
            padding: 14,
          }}
        >
          <BankDisc name="CIC" icon={Landmark} />
          <BankDisc name="" icon={Landmark} />
          <T weight={600} style={{ flex: 1 }}>
            Banque
          </T>
          <PalePill word="Renouveler" label="Renouveler" onPress={nothing} />
          <PalePill
            grey
            icon={ArrowLeftRight}
            label="Déplacer"
            onPress={nothing}
          />
          <AddPill label="Ajouter" onPress={nothing} />
        </Card>
      </Shown>
      <Shown title="Avec sa barre">
        <Card style={{ paddingVertical: 6 }}>
          <Row
            leading={<Disc icon={Zap} color={theme.chart4} />}
            title="Énergie"
            amount="68 €"
            meter={<Meter value={68} max={90} color={theme.chart4} />}
            subtitle="dans 3 jours"
            note="sur 90 €"
          />
        </Card>
      </Shown>
      <Shown title="Une carte chacune">
        <Row
          card
          leading={<Disc icon={Wallet} color={theme.chart1} />}
          title="Compte courant"
          amount="1 235 €"
          onPress={nothing}
        />
        <Row
          card
          open={open}
          leading={<Disc icon={Car} color={theme.chart7} />}
          title="Se déplie"
          amount="84 €"
          onPress={() => setOpen(!open)}
        />
      </Shown>
    </>
  )
}

const BLOCKS = [
  { name: 'Budgets suivis', icon: ShoppingCart },
  { name: 'Soldes', icon: Wallet },
  { name: 'Énergie', icon: Zap },
]

/** Rows put in order by hand, and a section's name that leads to its page. */
export function Sorting() {
  const theme = useTheme()
  const [blocks, setBlocks] = useState(BLOCKS)
  return (
    <>
      <Shown title="À ranger">
        <KeyedSortList
          items={blocks}
          keyOf={(block) => block.name}
          nameOf={(block) => block.name}
          height={58}
          onMove={(from, to) => setBlocks(moved(blocks, from, to))}
        >
          {({ name, icon }) => (
            <View
              style={{
                flex: 1,
                gap: 12,
                paddingLeft: 12,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <Disc icon={icon} color={theme.chart1} />
              <T size={18} weight={500}>
                {name}
              </T>
            </View>
          )}
        </KeyedSortList>
      </Shown>
      <Shown title="Une question à la fois">
        <PileCard count={3}>
          <View style={PILE_LINE}>
            <Disc icon={ShoppingCart} color={theme.primary} size={40} />
            <PileWords
              name="Librairie"
              words="Peut-être refusé le 8"
              cents={-1_850}
            />
          </View>
          <AnswerKeys
            name="Librairie"
            answers={[
              { value: 'keep', label: 'Garder' },
              { value: 'delete', label: 'Supprimer' },
            ]}
            onAnswer={nothing}
          />
        </PileCard>
      </Shown>
      <Shown title="Titre de section">
        <SectionTitle note="3 comptes" onOpen={nothing}>
          Patrimoine
        </SectionTitle>
        <SectionTitle count={2}>À ranger</SectionTitle>
        <SectionTitle end={<Amount cents={7388} />}>Les comptes</SectionTitle>
      </Shown>
    </>
  )
}

export function Bars() {
  const theme = useTheme()
  return (
    <>
      <Shown title="Jauges">
        <Card style={{ padding: 18, gap: 20 }}>
          <Meter value={55} max={100} color={theme.chart2} />
          <Meter value={40} max={100} coming={25} />
          <Meter value={120} max={100} color={theme.over} />
          <Meter value={0} max={100} />
        </Card>
        <Card style={{ minHeight: 65 }}>
          <MeterBackdrop
            radius={30}
            value={62}
            max={100}
            color={theme.chart3}
          />
          <Row
            leading={<Disc icon={ShoppingCart} color={theme.chart3} />}
            title="Courses"
            amount="182 €"
          />
        </Card>
      </Shown>
      <Shown title="Barre partagée">
        <Card style={{ padding: 18, gap: 16 }}>
          <SplitBar
            label="Logement 50 %, Courses 30 %, à venir 20 %"
            parts={[
              { key: 'a', value: 50, color: theme.chart1 },
              { key: 'b', value: 30, color: theme.chart2 },
              { key: 'c', value: 20, color: theme.chart2, fill: 'pale' },
            ]}
          />
          <Legend
            list
            items={[
              { label: 'Logement', color: theme.chart1, amount: '500 €' },
              { label: 'Courses', color: theme.chart2, amount: '300 €' },
              {
                label: 'À venir',
                color: theme.chart2,
                amount: '200 €',
                marker: 'pale',
              },
            ]}
          />
        </Card>
      </Shown>
      <Shown title="Légende">
        <View style={{ paddingHorizontal: 5, gap: 14 }}>
          <SplitBar
            total={100}
            parts={[
              { key: 'a', value: 45, color: theme.income },
              { key: 'b', value: 20, color: theme.savings, fill: 'pale' },
            ]}
          />
          <Legend
            items={[
              {
                label: 'Entrées',
                color: theme.income,
                marker: 'in',
                amount: '2 100 €',
              },
              {
                label: 'Sorties',
                color: theme.expense,
                marker: 'out',
                amount: '1 480 €',
              },
              { label: 'Épargne', color: theme.savings, marker: 'square' },
            ]}
          />
          <T size={16.5} color={theme.muted}>
            Jamais la couleur seule
          </T>
        </View>
      </Shown>
    </>
  )
}
