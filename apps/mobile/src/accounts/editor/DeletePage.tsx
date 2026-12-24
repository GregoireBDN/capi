import {
  closedMonthsWords,
  deletedWith,
  sameName,
} from '@capi/shared/account-deletion'
import type { DeletedKind } from '@capi/shared/account-deletion'
import { REAUTH_API_MESSAGE } from '@capi/shared/reauth'
import { useQuery } from '@tanstack/react-query'
import {
  Bitcoin,
  ChartLine,
  CircleCheck,
  Coins,
  FileText,
  KeyRound,
  ListChecks,
  LogOut,
  PencilLine,
  Receipt,
  Repeat,
  Trash2,
  Wallet,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { signOut } from '#/lib/queries'
import { ApiError } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import type { Tone } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { deletionPreviewQuery } from '../queries'

const COUNT = new Intl.NumberFormat('fr-FR')

/** Each kind of data's icon and colour (#297). */
const KIND_LOOK: Record<DeletedKind, [LucideIcon, Tone]> = {
  transactions: [Receipt, 'chart1'],
  imports: [FileText, 'chart7'],
  snapshots: [Wallet, 'chart6'],
  cryptoHoldings: [Bitcoin, 'chart2'],
  positionStatements: [ChartLine, 'chart8'],
  dividends: [Coins, 'chart3'],
  walletKeys: [KeyRound, 'chart4'],
  recurringItems: [Repeat, 'chart5'],
  rules: [ListChecks, 'chart4'],
}

/** The API wants a sign-in of the last 5 minutes before it deletes. */
export const needsFreshSignIn = (failure: unknown): boolean =>
  failure instanceof ApiError &&
  failure.status === 403 &&
  JSON.stringify(failure.body ?? '').includes(REAUTH_API_MESSAGE)

function Line({
  icon,
  color,
  label,
  count,
}: {
  icon: LucideIcon
  color: string
  label: string
  count?: number
}) {
  return (
    <View
      accessible
      style={{
        minHeight: 56,
        gap: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Disc icon={icon} color={color} />
      <T size={18} style={{ flex: 1 }}>
        {label}
      </T>
      {count !== undefined && (
        <T size={18} weight={600} tabular>
          {COUNT.format(count)}
        </T>
      )}
    </View>
  )
}

/**
 * The account panel's last page (#297): what deleting the account removes,
 * and its name to type before « Supprimer définitivement ». The API wants a
 * recent sign-in: when the session's is older, the page says so and offers
 * to sign in again, after which the deletion passes.
 */
export function DeletePage({
  account,
  busy,
  error,
  stale,
  onBack,
  onDelete,
}: {
  account: AccountDto
  busy: boolean
  error: string | null
  /** The API refused: the last sign-in is too old. */
  stale: boolean
  onBack: () => void
  onDelete: () => void
}) {
  const theme = useTheme()
  const preview = useQuery(deletionPreviewQuery(account.id))
  const [typed, setTyped] = useState('')
  const kinds = preview.data ? deletedWith(preview.data, account) : []
  const closed = closedMonthsWords(preview.data?.closedMonths ?? 0)
  return (
    <DetailPage
      title="Supprimer le compte"
      back="Retour au compte"
      onBack={onBack}
    >
      {preview.isError && !preview.data ? (
        <View style={{ gap: 10 }}>
          <T color={theme.destructive}>
            Impossible de savoir ce qui sera supprimé
          </T>
          <Button
            kind="quiet"
            label="Réessayer"
            busy={preview.isFetching}
            onPress={() => void preview.refetch()}
          />
        </View>
      ) : (
        <Card
          accessibilityLabel="Supprimé avec le compte"
          style={{ paddingHorizontal: 16, paddingVertical: 6, minHeight: 68 }}
        >
          {preview.data && kinds.length === 0 && (
            <Line
              icon={CircleCheck}
              color={theme.chart6}
              label="Aucune donnée dans ce compte"
            />
          )}
          {kinds.map(({ kind, count, label }) => (
            <Line
              key={kind}
              icon={KIND_LOOK[kind][0]}
              color={theme[KIND_LOOK[kind][1]]}
              label={label}
              count={count}
            />
          ))}
        </Card>
      )}
      {closed && (
        <T size={16} color={theme.muted} style={{ paddingHorizontal: 6 }}>
          {closed}
        </T>
      )}
      <TextField
        icon={PencilLine}
        label={`Tape « ${account.name} » pour confirmer`}
        value={typed}
        onChange={setTyped}
        autoCorrect={false}
      />
      {stale ? (
        <>
          <T
            size={16}
            weight={500}
            color={theme.destructive}
            accessibilityRole="alert"
            style={{ textAlign: 'center' }}
          >
            Par sécurité, reconnecte-toi puis recommence
          </T>
          <Button
            kind="quiet"
            icon={LogOut}
            label="Me reconnecter"
            onPress={() => void signOut()}
          />
        </>
      ) : (
        error && (
          <T
            size={16}
            weight={500}
            color={theme.destructive}
            accessibilityRole="alert"
            style={{ textAlign: 'center' }}
          >
            {error}
          </T>
        )
      )}
      <Button
        kind="danger"
        icon={Trash2}
        label="Supprimer définitivement"
        busy={busy}
        disabled={!sameName(typed, account.name) || !preview.data}
        onPress={onDelete}
      />
    </DetailPage>
  )
}
