import { formatSignedRate, signedCents } from '@capi/shared/accounts'
import { changePeriodText } from '@capi/shared/crypto-account'
import type { WalletStatus } from '@capi/shared/crypto-account'
import { investedSourceText } from '@capi/shared/invested'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import { Check, RefreshCw, TriangleAlert } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { ActivityIndicator, View } from 'react-native'
import type { AccountDto, AccountPerformanceDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { Fact, gainColor, Words } from './AssetCard'

/** One short line under the figure: a small mark, then its words. */
function StatusLine({
  icon: Icon,
  warning = false,
  busy = false,
  children,
}: {
  icon: LucideIcon
  warning?: boolean
  busy?: boolean
  children: string
}) {
  const theme = useTheme()
  const ink = warning ? theme.amber : theme.muted
  return (
    <View accessible style={{ flexDirection: 'row', gap: 7 }}>
      <View style={{ width: 18, paddingTop: 2, alignItems: 'center' }}>
        {busy ? (
          <ActivityIndicator size="small" color={ink} />
        ) : (
          <Icon size={17} color={Icon === Check ? theme.good : ink} />
        )}
      </View>
      <T size={15.5} color={ink} style={{ flex: 1 }}>
        {children}
      </T>
    </View>
  )
}

const FRESHNESS_ICONS: Record<WalletStatus['freshness']['kind'], LucideIcon> = {
  busy: RefreshCw,
  off: TriangleAlert,
  never: RefreshCw,
  read: Check,
}

/**
 * How fresh a wallet's balances are, in one line (#294), then one line per
 * thing that went wrong.
 */
export function WalletStatusLines({ status }: { status: WalletStatus }) {
  const warnings = [
    status.failed,
    ...status.chains,
    status.stale,
    status.missing,
  ].filter((text): text is string => text !== null)
  return (
    <View style={{ gap: 3, paddingHorizontal: 5 }}>
      <StatusLine
        icon={FRESHNESS_ICONS[status.freshness.kind]}
        busy={status.freshness.kind === 'busy'}
      >
        {status.freshness.text}
      </StatusLine>
      {warnings.map((text) => (
        <StatusLine key={text} icon={TriangleAlert} warning>
          {text}
        </StatusLine>
      ))}
    </View>
  )
}

/** A warning of an account read from typed lines or an export. */
export function Warnings({ lines }: { lines: readonly string[] }) {
  if (lines.length === 0) return null
  return (
    <View style={{ gap: 3, paddingHorizontal: 5 }}>
      {lines.map((text) => (
        <StatusLine key={text} icon={TriangleAlert} warning>
          {text}
        </StatusLine>
      ))}
    </View>
  )
}

/**
 * The value on the page (E, « Sans cartes en haut »): what it is, the
 * figure in whole euros, its change since the value before, then how fresh
 * it is.
 */
export function AccountValue({
  label,
  valueCents,
  performance,
  children,
}: {
  /** « Valeur », « Valeur du wallet ». */
  label: string
  valueCents: number | null
  performance: AccountPerformanceDto
  children?: ReactNode
}) {
  const theme = useTheme()
  const change = performance.sincePrevious
  const year = (performance.valueDate ?? '').slice(0, 4)
  return (
    <BigFigure
      label={label}
      value={valueCents === null ? '—' : formatWholeEuros(valueCents)}
    >
      {change && (
        <View
          accessible
          style={{
            gap: 6,
            marginTop: -6,
            paddingHorizontal: 5,
            flexDirection: 'row',
            flexWrap: 'wrap',
          }}
        >
          <T
            size={16.5}
            weight={600}
            tabular
            color={gainColor(change.changeCents, theme)}
          >
            {signedCents(change.changeCents)}
          </T>
          <T size={16.5} color={theme.muted}>
            {changePeriodText(change.fromDate, performance.valueDate, year)}
          </T>
        </View>
      )}
      {children}
    </BigFigure>
  )
}

/** Why the result is not known yet, in one sentence. */
const unknownWords = (account: AccountDto) =>
  account.cryptoSource === 'exchange'
    ? 'Vos exports n’indiquent pas le prix d’achat de vos actifs : précisez d’où viennent vos cryptos pour voir le résultat.'
    : 'Le prix de revient de vos cryptos n’est pas encore connu : précisez d’où elles viennent pour voir le résultat.'

/** Sales into euros (#373): realised, apart from the result. */
function Realised({
  realised,
}: {
  realised: NonNullable<AccountPerformanceDto['realised']>
}) {
  const theme = useTheme()
  return (
    <>
      <Fact
        label="Plus-value réalisée"
        value={signedCents(realised.yearCents)}
        color={
          realised.yearCents === 0
            ? undefined
            : gainColor(realised.yearCents, theme)
        }
        note={<Words>cette année</Words>}
      />
      <Words>
        {[
          `${signedCents(realised.totalCents)} réalisés en tout`,
          realised.unknownCount > 0 &&
            `${plural(realised.unknownCount, 'vente')} au coût inconnu`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Words>
    </>
  )
}

/** A result or a change: the amount in its colour, its rate under it. */
export function GainFact({
  label,
  cents,
  rate,
}: {
  label: string
  cents: number
  rate: number | null
}) {
  const theme = useTheme()
  const color = gainColor(cents, theme)
  return (
    <Fact
      label={label}
      value={signedCents(cents)}
      color={cents === 0 ? undefined : color}
      note={
        rate !== null && <Words color={color}>{formatSignedRate(rate)}</Words>
      }
    />
  )
}

/**
 * What the value is made of (#360): what was invested, the result and the
 * change over one year, the gains realised, then where the invested amount
 * comes from. A cost not known yet is one sentence, never a dash.
 */
export function AccountResult({
  account,
  performance,
}: {
  account: AccountDto
  performance: AccountPerformanceDto
}) {
  const { contributionsCents, gainCents, sinceOneYear, realised } = performance
  const known = contributionsCents !== null && gainCents !== null
  const source = known ? investedSourceText(account, performance) : null
  const linked = known ? performance.linkedAfterValueCents : 0
  return (
    <Card style={{ padding: 14, gap: 8 }}>
      {known ? (
        <>
          <Fact label="Investi" value={formatCents(contributionsCents)} />
          <GainFact
            label="Résultat"
            cents={gainCents}
            rate={performance.returnRate}
          />
        </>
      ) : (
        <Words>{unknownWords(account)}</Words>
      )}
      {sinceOneYear && (
        <GainFact
          label="Sur 1 an"
          cents={sinceOneYear.changeCents}
          rate={sinceOneYear.changeRate}
        />
      )}
      {realised && realised.count > 0 && <Realised realised={realised} />}
      {source && <Words>{source}</Words>}
      {linked !== 0 && (
        <Words>
          {`${formatCents(Math.abs(linked))} ${linked > 0 ? 'versés' : 'retirés'} depuis la dernière valeur : ils compteront avec la prochaine.`}
        </Words>
      )}
    </Card>
  )
}
