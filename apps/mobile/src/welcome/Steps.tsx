import { parseAmountToCents } from '@capi/shared/amounts'
import { formatWholeEuros } from '@capi/shared/money'
import type { ModuleId } from '@capi/shared/modules'
import { MODULES, modulesOf } from '@capi/shared/modules'
import {
  WELCOME_ACCOUNT_KINDS,
  WELCOME_KIND_NAMES,
  foundLines,
  kindTakesStatement,
  monthParts,
  needLabel,
  offeredNeeds,
  previewFound,
  readingTitle,
  spentLabel,
  tickedNeeds,
  welcomeCards,
} from '@capi/shared/welcome'
import type {
  WelcomeAccountKind,
  WelcomeCard,
  WelcomeSummary,
} from '@capi/shared/welcome'
import { useQuery } from '@tanstack/react-query'
import {
  FileUp,
  Landmark,
  PiggyBank,
  Plus,
  RefreshCw,
  Wallet,
} from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { AmountField } from '#/add/AmountField'
import { modulesControllerChoose } from '#/api'
import type { ImportDetailDto } from '#/api/types.gen'
import { Failure } from '#/auth/AuthFrame'
import { NeedPill, needTone } from '#/auth/NeedPills'
import { useAttempt } from '#/auth/use-attempt'
import { bankConnectionsQuery } from '#/bank/queries'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS, categoryIcon } from '#/lib/icons'
import { modulesQuery, refreshAll } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { Legend } from '#/ui/Legend'
import { Row } from '#/ui/Row'
import { SplitBar } from '#/ui/SplitBar'
import { T } from '#/ui/T'
import { anotherAccount, firstBalance, welcomeSummaryQuery } from './flow'
import { FoundLine, Key, Ring, Title, Way } from './parts'
import { Rise } from './Stage'

/** The keys at the foot of a screen. */
function Foot({ children }: { children: React.ReactNode }) {
  return <View style={{ gap: 8, marginTop: 'auto' }}>{children}</View>
}

/**
 * 1. Where the operations come from, all of it on one screen: the hello as
 * a poster, the three ways at its foot. « Relier ma banque » is always
 * shown, paled with « Bientôt » until a bank can be connected.
 */
export function WaysStep({
  name,
  reading,
  onFile,
  onBalance,
  onBank,
}: {
  name: string | undefined
  /** The file is being picked or sent. */
  reading: boolean
  onFile: () => void
  onBalance: () => void
  onBank: () => void
}) {
  const theme = useTheme()
  const withBank = useQuery(bankConnectionsQuery).data?.available === true
  return (
    <>
      <Rise at={0}>
        <Title
          title={name ? `Bienvenue,\n${name}.` : 'Bienvenue.'}
          note="Regardons ton mois."
        />
      </Rise>
      <Foot>
        <Rise at={1}>
          <Way
            first
            icon={FileUp}
            label="Déposer un relevé"
            hint="CSV ou PDF"
            color={theme.primary}
            busy={reading}
            onPress={onFile}
          />
        </Rise>
        <Rise at={2}>
          <Way
            icon={Wallet}
            label="Taper mon solde"
            color={theme.chart3}
            onPress={onBalance}
          />
        </Rise>
        <Rise at={3}>
          <Way
            icon={Landmark}
            label="Relier ma banque"
            color={theme.chart7}
            soon={!withBank}
            onPress={onBank}
          />
        </Rise>
      </Foot>
    </>
  )
}

/**
 * « Ajouter un compte », after the first: its kind, then its ways: a
 * statement or a balance for a bank account, its value for an investment.
 */
export function AnotherStep({
  reading,
  onFile,
  onBalance,
  onBack,
}: {
  reading: boolean
  onFile: (kind: WelcomeAccountKind) => void
  onBalance: (kind: WelcomeAccountKind) => void
  onBack: () => void
}) {
  const theme = useTheme()
  const [kind, setKind] = useState<WelcomeAccountKind>('savings')
  const bank = kindTakesStatement(kind)
  return (
    <>
      <Rise at={0}>
        <Title title="Un autre compte" />
      </Rise>
      <Rise at={1}>
        <Card style={{ padding: 10 }}>
          <ChoiceTiles
            columns={2}
            value={kind}
            onChange={setKind}
            options={WELCOME_ACCOUNT_KINDS.map((value) => ({
              value,
              label: WELCOME_KIND_NAMES[value],
              icon: ACCOUNT_ICONS[value].icon,
              color: theme[ACCOUNT_ICONS[value].tone],
            }))}
          />
        </Card>
      </Rise>
      <Rise at={2}>
        <View style={{ gap: 8 }}>
          {bank && (
            <Way
              icon={FileUp}
              label="Déposer un relevé"
              color={theme.primary}
              busy={reading}
              onPress={() => onFile(kind)}
            />
          )}
          <Way
            icon={Wallet}
            label={bank ? 'Taper son solde' : 'Taper sa valeur'}
            color={theme.chart3}
            onPress={() => onBalance(kind)}
          />
        </View>
      </Rise>
      <Foot>
        <Key quiet label="Retour" onPress={onBack} />
      </Foot>
    </>
  )
}

/**
 * « Taper mon solde »: one figure, and the account is made for the user,
 * followed by its balance alone (#775). `another`: an account added after
 * the first; an investment's figure is its value today.
 */
export function BalanceStep({
  another,
  onDone,
  onBack,
}: {
  another?: WelcomeAccountKind
  onDone: () => void
  onBack: () => void
}) {
  const theme = useTheme()
  const [typed, setTyped] = useState('')
  const { busy, failure, run } = useAttempt()
  const cents = parseAmountToCents(typed)
  const kind = another ?? 'checking'
  const bank = kindTakesStatement(kind)
  const save = () =>
    void run(async () => {
      if (cents === null) return
      await (another ? anotherAccount(another, cents) : firstBalance(cents))
      haptic.done()
      onDone()
    }, 'Pas enregistré, réessaie')
  return (
    <>
      <Rise at={0}>
        <Title
          title={bank ? 'Ton solde\naujourd’hui' : 'Sa valeur\naujourd’hui'}
          note={WELCOME_KIND_NAMES[kind]}
        />
      </Rise>
      <Rise at={1}>
        <Card
          style={{
            paddingVertical: 28,
            flexDirection: 'row',
            alignItems: 'baseline',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          <AmountField
            autoFocus
            label={`${bank ? 'Solde' : 'Valeur'}, ${WELCOME_KIND_NAMES[kind]}`}
            value={typed}
            onChange={setTyped}
            size={52}
            weight="figure"
            color={typed ? theme.foreground : theme.muted}
          />
          <T size={26} weight="figure" color={theme.muted}>
            €
          </T>
        </Card>
      </Rise>
      <Failure>{failure}</Failure>
      <Foot>
        <Key
          label="Continuer"
          busy={busy}
          disabled={cents === null}
          onPress={save}
        />
        <Key quiet label="Retour" onPress={onBack} />
      </Foot>
    </>
  )
}

/** How far the ring is: the file being read, read, then being written. */
const RING = { reading: 0.3, read: 0.7, writing: 1 } as const

/**
 * 2. « Capi lit »: the import's preview, told in a few lines. Nothing is
 * written before « Continuer », which confirms the import; « Annuler »
 * drops it.
 */
export function ReadingStep({
  detail,
  confirming,
  cancelling,
  onConfirm,
  onCancel,
}: {
  /** The preview, once the file is read. */
  detail: ImportDetailDto | undefined
  confirming: boolean
  cancelling: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const found = detail && previewFound(detail)
  const phase = !found ? 'reading' : confirming ? 'writing' : 'read'
  return (
    <>
      <Rise at={0}>
        <Ring share={RING[phase]} />
      </Rise>
      <Rise at={1}>
        <Title
          centre
          title={found ? readingTitle(found) : 'Capi lit ton relevé'}
        />
      </Rise>
      <Rise at={2}>
        <View style={{ gap: 8 }}>
          {found ? (
            foundLines(found).map((line) => (
              <FoundLine key={line}>{line}</FoundLine>
            ))
          ) : (
            <FoundLine done={false}>Opérations</FoundLine>
          )}
          <FoundLine done={false}>Abonnements</FoundLine>
        </View>
      </Rise>
      {found && (
        <Foot>
          <Key
            label="Continuer"
            busy={confirming}
            disabled={cancelling}
            onPress={onConfirm}
          />
          <Key
            quiet
            label="Annuler"
            busy={cancelling}
            disabled={confirming}
            onPress={onCancel}
          />
        </Foot>
      )}
    </>
  )
}

function CardDisc({ card }: { card: WelcomeCard }) {
  const theme = useTheme()
  if (card.kind === 'category') {
    const { category } = card
    return (
      <Disc
        icon={categoryIcon(category.categoryId === null ? null : category.icon)}
        color={category.color ?? theme.chartOther}
      />
    )
  }
  const saved = card.kind === 'saved'
  return (
    <Disc
      icon={saved ? PiggyBank : RefreshCw}
      color={saved ? theme.good : theme.chart7}
    />
  )
}

/**
 * 3. « Ton mois », on the pale page: one figure, where it went, and up to
 * three things found. « Ajouter un compte » takes the other accounts, one
 * at a time, and comes back here.
 */
export function MonthStep({
  onAdd,
  onDone,
}: {
  onAdd: () => void
  onDone: () => void
}) {
  const theme = useTheme()
  const summary = useQuery(welcomeSummaryQuery)
  const month = summary.data?.month ?? null
  const parts =
    month === null
      ? []
      : monthParts(month).map((part) => ({
          key: part.key,
          label: part.label,
          value: part.value,
          color: part.color ?? theme.chartOther,
          fill: part.rest ? ('pale' as const) : ('solid' as const),
        }))
  return (
    <>
      {month !== null && summary.data ? (
        <>
          <Rise at={0}>
            <BigFigure
              label={spentLabel(month)}
              value={formatWholeEuros(month.expenseCents)}
            >
              <SplitBar parts={parts} label="Dépenses par catégorie" />
              <Legend items={parts} />
            </BigFigure>
          </Rise>
          <Rise at={1}>
            <View style={{ gap: 8 }}>
              {welcomeCards(summary.data).map((card) => (
                <Row
                  key={card.kind}
                  card
                  leading={<CardDisc card={card} />}
                  title={card.title}
                  subtitle={card.subtitle}
                  amount={card.amount}
                />
              ))}
            </View>
          </Rise>
        </>
      ) : (
        <Rise at={0}>
          <Title
            title={summary.isPending ? 'Ton mois' : 'C’est noté'}
            note={summary.isPending ? undefined : 'Tes autres comptes aussi ?'}
          />
        </Rise>
      )}
      <Foot>
        <Key label="Continuer" onPress={onDone} />
        <Key quiet icon={Plus} label="Ajouter un compte" onPress={onAdd} />
      </Foot>
    </>
  )
}

/**
 * 4. « On garde quoi ? »: one pill per module, what Capi found first and
 * named by it, ticked when it is on or was found, saved by « C’est parti ».
 */
export function NeedsStep({
  summary,
  onDone,
}: {
  summary: WelcomeSummary | undefined
  onDone: () => void
}) {
  const modules = useQuery(modulesQuery).data?.modules
  const suggested = summary?.suggested ?? []
  const [flipped, setFlipped] = useState<ReadonlySet<ModuleId> | null>(null)
  const chosen =
    flipped ??
    tickedNeeds(
      (id) =>
        modules?.find((module) => module.id === id)?.enabled ??
        MODULES[id].defaultOn,
      suggested,
    )
  const { busy, failure, run } = useAttempt()
  const flip = (id: ModuleId) => {
    const next = new Set(chosen)
    if (!next.delete(id)) next.add(id)
    setFlipped(next)
  }
  const save = () =>
    void run(async () => {
      await modulesControllerChoose<true>({
        body: { enabled: modulesOf(chosen) },
      })
      haptic.done()
      void refreshAll()
      onDone()
    }, 'Pas enregistré, réessaie')
  return (
    <>
      <Rise at={0}>
        <Title
          title="On garde quoi ?"
          note={
            suggested.length > 0
              ? 'Capi a coché ce qu’il a trouvé.'
              : 'Tout se change dans Réglages.'
          }
        />
      </Rise>
      <Rise at={1}>
        <View style={{ gap: 8 }}>
          {offeredNeeds(suggested).map((id) => (
            <NeedPill
              key={id}
              id={id}
              tone={needTone(id)}
              label={needLabel(id, summary)}
              on={chosen.has(id)}
              onFlip={() => flip(id)}
            />
          ))}
        </View>
      </Rise>
      <Failure>{failure}</Failure>
      <Foot>
        <Key label="C’est parti" busy={busy} onPress={save} />
      </Foot>
    </>
  )
}
