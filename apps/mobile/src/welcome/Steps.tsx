import { parseAmountToCents } from '@capi/shared/amounts'
import { formatWholeEuros } from '@capi/shared/money'
import {
  WELCOME_KIND_NAMES,
  foundLines,
  kindTakesStatement,
  monthParts,
  previewFound,
  readingTitle,
  spentLabel,
  welcomeCards,
} from '@capi/shared/welcome'
import type { WelcomeAccountKind, WelcomeCard } from '@capi/shared/welcome'
import { useQuery } from '@tanstack/react-query'
import {
  FileUp,
  Landmark,
  PiggyBank,
  RefreshCw,
  Wallet,
} from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { AmountField } from '#/add/AmountField'
import type { ImportDetailDto } from '#/api/types.gen'
import { Failure } from '#/auth/AuthFrame'
import { useAttempt } from '#/auth/use-attempt'
import { GuideList, GuideMark } from '#/bank-guide/Guide'
import type { GuideChoice } from '#/bank-guide/use-guide'
import { bankConnectionsQuery } from '#/bank/queries'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Legend } from '#/ui/Legend'
import { Row } from '#/ui/Row'
import { SplitBar } from '#/ui/SplitBar'
import { T } from '#/ui/T'
import { anotherAccount, firstBalance, welcomeSummaryQuery } from './flow'
import { useInk } from './ink'
import { ExampleCard } from './ExampleCard'
import { FoundLine, Key, Ring, Title, Way } from './parts'
import { Foot, KeyPair, Rise } from './Stage'

/**
 * 1. The hello, what Capi looks like once filled (`ExampleCard`, #1910: an
 * import takes time, the example comes first), and under it where the
 * operations come from, three ways at the foot. Each asks the bank next (the
 * owner, 2026-12-30): the statement goes on to where its file is found,
 * step by step. « Relier ma banque » is always shown, paled with
 * « Bientôt » until a bank can be connected.
 */
export function WaysStep({
  name,
  onStatement,
  onBalance,
  onBank,
  onExample,
  opening,
}: {
  name: string | undefined
  /** « Déposer un relevé »: the bank, its export, then the file. */
  onStatement: () => void
  onBalance: () => void
  onBank: () => void
  /** « Voir un exemple », and whether it is being opened. */
  onExample: () => void
  opening: boolean
}) {
  const theme = useTheme()
  const ink = useInk()
  const withBank = useQuery(bankConnectionsQuery).data?.available === true
  return (
    <>
      <Rise at={0}>
        <Title title={name ? `Bienvenue,\n${name}.` : 'Bienvenue.'} />
      </Rise>
      <Rise at={1}>
        <ExampleCard opening={opening} onPress={onExample} />
      </Rise>
      <Foot>
        <T size={19} color={ink.soft} style={{ marginBottom: 2 }}>
          Ou commence avec tes chiffres
        </T>
        <Rise at={2}>
          <Way
            first
            icon={FileUp}
            label="Déposer un relevé"
            hint="Guidé pas à pas"
            color={theme.primary}
            onPress={onStatement}
          />
        </Rise>
        <Rise at={2}>
          <Way
            icon={Wallet}
            label="Taper mon solde"
            hint="Un chiffre suffit"
            color={theme.chart3}
            onPress={onBalance}
          />
        </Rise>
        <Rise at={3}>
          <Way
            icon={Landmark}
            label="Relier ma banque"
            hint="Tout arrive seul"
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
 * A bank account after the first, its kind touched in « Tu as »: its two
 * ways, a statement or a balance. The account is made and named for the
 * user.
 */
export function AnotherStep({
  kind,
  reading,
  onFile,
  onBalance,
  onBack,
}: {
  kind: WelcomeAccountKind
  reading: boolean
  onFile: () => void
  onBalance: () => void
  onBack: () => void
}) {
  const theme = useTheme()
  return (
    <>
      <Rise at={0}>
        <Title title={WELCOME_KIND_NAMES[kind]} />
      </Rise>
      <Rise at={1}>
        <View style={{ gap: 8 }}>
          <Way
            icon={FileUp}
            label="Déposer un relevé"
            color={theme.primary}
            busy={reading}
            onPress={onFile}
          />
          <Way
            icon={Wallet}
            label="Taper son solde"
            color={theme.primary}
            onPress={onBalance}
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
 * « Taper mon solde »: the bank first (« Ta banque ? », the owner,
 * 2026-12-30), then one figure, and the account is made for the user at
 * that bank, followed by its balance alone (#775). `another`: an account
 * added after the first, no bank asked; an investment's figure is its
 * value today.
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
  const [choice, setChoice] = useState<GuideChoice | null>(null)
  const { busy, failure, run } = useAttempt()
  const cents = parseAmountToCents(typed)
  const kind = another ?? 'checking'
  const bank = kindTakesStatement(kind)
  /** What is typed: a balance, or what an investment is worth. */
  const held = bank || kind === 'meal_voucher'
  /** The first account's bank, once chosen from those Capi knows. */
  const known = choice && choice !== 'other' ? choice : null
  const save = () =>
    void run(async () => {
      if (cents === null) return
      await (another
        ? anotherAccount(another, cents)
        : firstBalance(cents, known?.name))
      haptic.done()
      onDone()
    }, 'Pas enregistré, réessaie')
  if (!another && choice === null)
    return (
      <>
        <Rise at={0}>
          <Title title="Ta banque ?" />
        </Rise>
        <Rise at={1}>
          <GuideList onPick={setChoice} />
        </Rise>
        <Foot>
          <Key quiet label="Retour" onPress={onBack} />
        </Foot>
      </>
    )
  return (
    <>
      <Rise at={0}>
        {known ? (
          <Title
            mark={<GuideMark guide={known} />}
            title={known.name}
            note="Ton solde aujourd’hui"
          />
        ) : (
          <Title
            title={held ? 'Ton solde\naujourd’hui' : 'Sa valeur\naujourd’hui'}
            note={WELCOME_KIND_NAMES[kind]}
          />
        )}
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
            label={`${held ? 'Solde' : 'Valeur'}, ${WELCOME_KIND_NAMES[kind]}`}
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
        <KeyPair
          back={
            <Key
              quiet
              label="Retour"
              onPress={another ? onBack : () => setChoice(null)}
            />
          }
          on={
            <Key
              label="Continuer"
              busy={busy}
              disabled={cents === null}
              onPress={save}
            />
          }
        />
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
          <KeyPair
            back={
              <Key
                quiet
                label="Annuler"
                busy={cancelling}
                disabled={confirming}
                onPress={onCancel}
              />
            }
            on={
              <Key
                label="Continuer"
                busy={confirming}
                disabled={cancelling}
                onPress={onConfirm}
              />
            }
          />
        </Foot>
      )}
      {!found && <Foot>{null}</Foot>}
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
 * three things found.
 */
export function MonthStep({ onDone }: { onDone: () => void }) {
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
          <Title title={summary.isPending ? 'Ton mois' : 'C’est noté'} />
        </Rise>
      )}
      <Foot>
        <Key label="Continuer" onPress={onDone} />
      </Foot>
    </>
  )
}
