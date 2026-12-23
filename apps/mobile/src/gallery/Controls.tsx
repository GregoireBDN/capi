import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  Ellipsis,
  PencilLine,
  PiggyBank,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows, ChoiceTiles } from '#/ui/Choices'
import { RoundKey } from '#/ui/RoundKey'
import { SwitchRow, TextRow } from '#/ui/SettingRow'
import { Shown } from './Frame'

const nothing = () => undefined

export function Buttons() {
  const theme = useTheme()
  const [busy, setBusy] = useState(false)
  const [on, setOn] = useState(true)
  const [note, setNote] = useState('')
  return (
    <>
      <Shown title="Boutons">
        <Button
          icon={Check}
          label="Enregistrer"
          busy={busy}
          onPress={() => {
            setBusy(true)
            setTimeout(() => setBusy(false), 1_200)
          }}
        />
        <Button
          kind="quiet"
          icon={Plus}
          label="Ajouter une ligne"
          onPress={nothing}
        />
        <Button
          kind="danger"
          icon={Trash2}
          label="Supprimer"
          onPress={nothing}
        />
        <Button label="Pas encore" disabled onPress={nothing} />
      </Shown>
      <Shown title="Touches rondes">
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <RoundKey label="Plus" icon={Plus} kind="solid" onPress={nothing} />
          <RoundKey
            label="Jour"
            icon={CalendarDays}
            kind="band"
            onPress={nothing}
          />
          <RoundKey
            label="Actions"
            icon={Ellipsis}
            kind="card"
            onPress={nothing}
          />
          <RoundKey label="Modifier" icon={PencilLine} onPress={nothing} />
          <RoundKey
            label="Éteinte"
            icon={Plus}
            kind="band"
            disabled
            onPress={nothing}
          />
        </View>
      </Shown>
      <Shown title="Réglages">
        <Card style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
          <SwitchRow
            icon={Bell}
            color={theme.chart2}
            label="Me prévenir avant chaque prélèvement"
            value={on}
            onChange={setOn}
          />
          <SwitchRow
            icon={PiggyBank}
            color={theme.chart3}
            label="Éteint"
            value={!on}
            onChange={(next) => setOn(!next)}
          />
          <TextRow
            icon={PencilLine}
            color={theme.chart1}
            label="Libellé"
            value={note}
            maxLength={60}
            onChange={setNote}
          />
        </Card>
      </Shown>
    </>
  )
}

export function Choosing() {
  const theme = useTheme()
  const [kind, setKind] = useState('out')
  const [every, setEvery] = useState<string | null>(null)
  const [account, setAccount] = useState('a')
  return (
    <>
      <Shown title="Tuiles">
        <ChoiceTiles
          value={kind}
          onChange={setKind}
          options={[
            {
              value: 'out',
              label: 'Dépense',
              icon: ArrowUpRight,
              color: theme.expense,
            },
            {
              value: 'in',
              label: 'Revenu',
              icon: ArrowDownLeft,
              color: theme.income,
            },
            {
              value: 'move',
              label: 'Virement',
              icon: ArrowLeftRight,
              color: theme.savings,
            },
          ]}
        />
      </Shown>
      <Shown title="Rien de choisi">
        <ChoiceTiles
          columns={2}
          missing
          value={every}
          onChange={setEvery}
          options={[
            { value: 'month', label: 'Chaque mois' },
            { value: 'quarter', label: 'Chaque trimestre' },
            { value: 'year', label: 'Chaque année' },
            { value: 'once', label: 'Une fois', disabled: true },
          ]}
        />
      </Shown>
      <Shown title="Lignes">
        <Card style={{ padding: 7 }}>
          <ChoiceRows
            value={account}
            onChange={setAccount}
            options={[
              {
                value: 'a',
                label: 'Compte courant',
                icon: Wallet,
                color: theme.chart1,
                cents: 123_456,
              },
              {
                value: 'b',
                label: 'Livret A',
                note: 'Épargne',
                icon: PiggyBank,
                color: theme.chart3,
                cents: 850_000,
              },
              {
                value: 'c',
                label: 'Compte joint de la maison et des vacances',
                icon: Wallet,
                color: theme.chart7,
                cents: -4_210,
              },
            ]}
          />
        </Card>
      </Shown>
    </>
  )
}
