import { EyeOff, Pencil, Tags, Users } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import {
  formatCalendarDate,
  formatCents,
  formatWholeEuros,
} from '@capi/shared/money'
import type {
  CategoryDto,
  SharedBudgetMonthDto,
  SharedLineDetailDto,
  SharedLineDto,
  SharedOperationDto,
} from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { RoundKey } from '#/ui/RoundKey'
import { Row } from '#/ui/Row'
import { SwitchRow, ValueRow } from '#/ui/SettingRow'
import { SplitBar } from '#/ui/SplitBar'
import { T } from '#/ui/T'
import { PanelPage } from '#/ui/PanelPage'

const CARD = { paddingVertical: 6, paddingHorizontal: 14 }

/**
 * A shared line (#562): what both paid against its target, each member's
 * part (the other's operations only when they share them), the user's own
 * categories that fill it and whether the other reads their operations.
 */
export function SharedLinePage({
  data,
  line,
  detail,
  categories,
  busy,
  onEdit,
  onCategories,
  onShare,
}: {
  data: SharedBudgetMonthDto
  line: SharedLineDto
  detail: SharedLineDetailDto | undefined
  categories: readonly CategoryDto[]
  /** A change is being saved. */
  busy: boolean
  onEdit: () => void
  onCategories: () => void
  onShare: (shareDetail: boolean) => void
}) {
  const theme = useTheme()
  const [open, setOpen] = useState<'me' | 'partner' | null>(null)
  const partner = data.members.find((m) => m.member === 'partner')
  const mine = categories.filter((c) => line.categoryIds.includes(c.id))
  const members = [
    {
      key: 'me' as const,
      name: 'Toi',
      cents: line.meCents,
      color: theme.chart1,
      operations: detail?.mine,
      hidden: false,
      until: null,
    },
    {
      key: 'partner' as const,
      name: data.partnerName,
      cents: line.partnerCents,
      color: theme.chart7,
      operations: detail?.partner ?? undefined,
      hidden: !line.partnerShares,
      until: partner?.status === 'partial' ? partner.dataUntil : null,
    },
  ]
  return (
    <PanelPage
      title={line.name}
      leading={<Disc icon={categoryIcon(line.icon)} color={line.color} />}
      end={
        <RoundKey
          kind="card"
          label="Modifier la ligne"
          icon={Pencil}
          onPress={onEdit}
        />
      }
    >
      <View
        accessible
        accessibilityLabel={`${formatWholeEuros(line.spentCents)} sur ${formatWholeEuros(line.targetCents)}`}
        style={{ gap: 8 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7 }}>
          <T size={32} weight="figure" tabular maxFontSizeMultiplier={1}>
            {formatWholeEuros(line.spentCents)}
          </T>
          <T size={17} color={theme.muted} tabular>
            / {formatWholeEuros(line.targetCents)}
          </T>
        </View>
        <SplitBar
          joined
          height={11}
          total={Math.max(line.targetCents, line.spentCents, 1)}
          parts={members.map((m) => ({
            key: m.key,
            value: Math.max(m.cents, 0),
            color: m.color,
          }))}
        />
      </View>
      <View style={{ gap: 9 }}>
        {members.map((m) => (
          <Card key={m.key} style={{ borderRadius: 24 }}>
            <Row
              leading={<Disc monogram={m.name} color={m.color} solid />}
              title={m.name}
              subtitle={
                m.until ? `jusqu’au ${Number(m.until.slice(8, 10))}` : undefined
              }
              amount={formatWholeEuros(m.cents)}
              trailing={
                m.hidden ? (
                  <EyeOff
                    size={20}
                    color={theme.muted}
                    accessibilityLabel="Détail non partagé"
                  />
                ) : undefined
              }
              open={m.hidden ? undefined : open === m.key}
              onPress={
                m.hidden
                  ? undefined
                  : () => setOpen(open === m.key ? null : m.key)
              }
            />
            {open === m.key && m.operations && (
              <Operations operations={m.operations} />
            )}
          </Card>
        ))}
      </View>
      <Card style={CARD}>
        <ValueRow
          icon={Tags}
          color={theme.chart3}
          label="Tes catégories"
          value={
            mine.length === 0
              ? 'Choisir'
              : mine.map((category) => category.name).join(', ')
          }
          onPress={onCategories}
        />
        <SwitchRow
          icon={Users}
          color={theme.chart7}
          label={`Montrer mes opérations à ${data.partnerName}`}
          value={line.shareDetail}
          disabled={line.categoryIds.length === 0 || busy}
          onChange={onShare}
        />
      </Card>
    </PanelPage>
  )
}

function Operations({
  operations,
}: {
  operations: readonly SharedOperationDto[]
}) {
  const theme = useTheme()
  if (operations.length === 0)
    return (
      <T size={16.5} color={theme.muted} style={{ padding: 14, paddingTop: 0 }}>
        Aucune opération
      </T>
    )
  return (
    <View style={{ gap: 8, paddingHorizontal: 14, paddingBottom: 14 }}>
      {operations.map((operation, at) => (
        <View
          key={`${operation.bookedOn}-${at}`}
          accessible
          style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}
        >
          <T size={16.5} color={theme.muted} tabular style={{ width: 62 }}>
            {formatCalendarDate(operation.bookedOn).replace(/ \d{4}$/, '')}
          </T>
          <T size={16.5} numberOfLines={1} style={{ flex: 1 }}>
            {operation.label}
          </T>
          <T size={16.5} tabular>
            {formatCents(operation.amountCents)}
          </T>
        </View>
      ))}
    </View>
  )
}
