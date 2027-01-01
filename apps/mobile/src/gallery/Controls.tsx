import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  Ellipsis,
  KeyRound,
  Mail,
  PencilLine,
  PiggyBank,
  Plus,
  Tag,
  Trash2,
  Wallet,
} from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { asUsual } from '@capi/shared/amount-shortcut'
import { parseEurosToCents } from '@capi/shared/amounts'
import type { AmountSign } from '@capi/shared/amounts'
import { wheelColor } from '@capi/shared/color-wheel'
import { billSlices } from '@capi/shared/figure-bar'
import { EMPTY_SHARE } from '@capi/shared/shares'
import { WHOLE_BPS } from '@capi/shared/usual-share'
import { HowMany } from '#/add/HowMany'
import { MoneyFigure } from '#/amount/MoneyFigure'
import { PlannedAmount } from '#/amount/PlannedAmount'
import { SliceBar } from '#/amount/SliceBar'
import { LockScreen } from '#/auth/LockScreen'
import { useTheme } from '#/lib/theme'
import { CategorySharingCard } from '#/owed/CategorySharingCard'
import { PartFigure } from '#/owed/PartFigure'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows, ChoiceTiles } from '#/ui/Choices'
import { ColorWheel } from '#/ui/ColorWheel'
import { CodeBoxes } from '#/ui/CodeBoxes'
import { PillChoice } from '#/ui/PillChoice'
import { RoundKey } from '#/ui/RoundKey'
import { SwitchRow, TextRow, ValueRow } from '#/ui/SettingRow'
import { TextField } from '#/ui/TextField'
import { TextLink } from '#/ui/TextLink'
import { Shown } from './Frame'

const nothing = () => undefined

/**
 * Beside a big figure (#1691): − and + for a step, over a bar of what the
 * month holds of it; one key as a balance's sign; numbers to touch for who
 * shares a bill, and its slices.
 */
function PlusAndMinus() {
  const theme = useTheme()
  const [people, setPeople] = useState(3)
  const [budget, setBudget] = useState('350')
  const [balance, setBalance] = useState('245,30')
  const [sign, setSign] = useState<AmountSign>('out')
  return (
    <Shown title="Plus et moins">
      <Card style={{ paddingHorizontal: 12, paddingVertical: 8 }}>
        <PlannedAmount
          label="Budget"
          value={budget}
          onChange={setBudget}
          stepCents={1_000}
          doneCents={24_500}
          color={theme.primary}
          shortcut={asUsual(32_000, parseEurosToCents(budget))}
          error={null}
          autoFocus={false}
        />
      </Card>
      <Card style={{ paddingHorizontal: 12, paddingVertical: 8 }}>
        <MoneyFigure
          label="Solde"
          value={balance}
          onChange={setBalance}
          sign={sign}
          onTurn={setSign}
        />
      </Card>
      <HowMany value={people} onChange={setPeople} />
      <SliceBar
        slices={billSlices({
          billCents: 6_000,
          mineCents: Math.round(6_000 / people),
          people,
          me: 'Toi',
          payer: 'Alex',
        })}
        color={theme.chart2}
        label="Ma part"
      />
    </Shown>
  )
}

/** Someone's part (#1879), and what a shared category makes of an expense. */
function SharingOne() {
  const [bps, setBps] = useState(4_000)
  const [mine, setMine] = useState(false)
  const usual = {
    people: [{ contactId: 'camille', name: 'Camille' }],
    mode: 'amount' as const,
    texts: ['25,60'],
  }
  return (
    <Shown title="Partager une dépense">
      <Card style={{ paddingHorizontal: 12, paddingVertical: 10 }}>
        <PartFigure
          name="Camille"
          bps={bps}
          max={WHOLE_BPS}
          onChange={setBps}
        />
      </Card>
      <CategorySharingCard
        totalCents={6_400}
        sharing={{
          usual,
          share: mine ? EMPTY_SHARE : usual,
          by: mine ? 'mine' : 'category',
        }}
        onMine={setMine}
      />
    </Shown>
  )
}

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
        <Button kind="card" label="Suivant" onPress={nothing} />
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
      <PlusAndMinus />
      <SharingOne />
      <Shown title="Réglages">
        <Card style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
          <ValueRow
            icon={Tag}
            color={theme.chart5}
            label="Catégorie"
            value="Restaurants & cafés"
            onPress={nothing}
          />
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
  const [months, setMonths] = useState(12)
  const [color, setColor] = useState(wheelColor({ hue: 195, tone: 2 }))
  return (
    <>
      <Shown title="Une couleur libre">
        <Card style={{ paddingVertical: 24, paddingHorizontal: 16 }}>
          <ColorWheel value={color} icon={Tag} onChange={setColor} />
        </Card>
      </Shown>
      <Shown title="Périodes">
        <PillChoice
          label="Période du graphique"
          value={months}
          onChange={setMonths}
          options={[
            { value: 6, label: '6 mois' },
            { value: 12, label: '1 an' },
            { value: 24, label: '2 ans' },
          ]}
        />
      </Shown>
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

export function Fields() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('trop court')
  return (
    <>
      <Shown title="Champs">
        <TextField
          icon={Mail}
          label="Email"
          value={email}
          onChange={setEmail}
        />
        <TextField
          icon={KeyRound}
          label="Mot de passe"
          secret
          value={password}
          onChange={setPassword}
          error="12 caractères ou plus"
        />
        <TextField icon={Mail} label="Email" value="ami@exemple.test" locked />
      </Shown>
      <Shown title="Code reçu">
        <CodeBoxes
          label="Code"
          onComplete={() =>
            new Promise((done) => setTimeout(() => done(false), 800))
          }
        />
      </Shown>
      <Shown title="Lien discret">
        <TextLink label="Mot de passe oublié ?" onPress={nothing} />
      </Shown>
    </>
  )
}

/** What covers Capi until Face ID passes. */
export function Lock() {
  return (
    <View style={{ height: 560, borderRadius: 30, overflow: 'hidden' }}>
      <LockScreen onUnlock={nothing} onSignOut={nothing} />
    </View>
  )
}
