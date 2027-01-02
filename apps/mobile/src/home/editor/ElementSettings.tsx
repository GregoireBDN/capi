import { ELEMENT_RULES } from '@capi/shared/dashboard'
import { moduleOfAccountType } from '@capi/shared/modules'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownWideNarrow,
  ArrowLeftRight,
  ArrowUpNarrowWide,
  Calendar,
  CalendarDays,
  CalendarRange,
  ArrowUpDown,
  HandCoins,
  PiggyBank,
  Plus,
  ShoppingCart,
  Undo2,
  Users,
  Wallet,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { categoryIcon, accountDisc } from '#/lib/icons'
import {
  accountsQuery,
  budgetsQuery,
  envelopesQuery,
  useModules,
} from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardWidgetDto } from '#/api/types.gen'
import { Button } from '#/ui/Button'
import { ChoiceTiles } from '#/ui/Choices'
import { T } from '#/ui/T'
import { openTrackedBudget } from '../open'
import { Choice } from './Choice'

interface Props {
  widget: DashboardWidgetDto
  onChange: (values: Partial<DashboardWidgetDto>) => void
  onDragging: (dragging: boolean) => void
}

/** One element's settings: how it shows first, then what it shows. */
export function ElementSettings(props: Props) {
  const { widget, onChange } = props
  const rule = ELEMENT_RULES[widget.type]
  const setting = (values: DashboardWidgetDto['settings']) =>
    onChange({ settings: { ...widget.settings, ...values } })
  return (
    <>
      {widget.type === 'balances' && (
        <Part icon={ArrowDownWideNarrow} title="Ordre">
          <ChoiceTiles
            value={widget.settings.balancesSort ?? 'order'}
            onChange={(balancesSort) => setting({ balancesSort })}
            options={[
              { value: 'order', label: 'Mon ordre', icon: ArrowUpDown },
              {
                value: 'desc',
                label: 'Décroissant',
                icon: ArrowDownWideNarrow,
              },
              { value: 'asc', label: 'Croissant', icon: ArrowUpNarrowWide },
            ]}
          />
        </Part>
      )}
      {widget.type === 'upcoming_debits' && (
        <Part icon={Calendar} title="Période">
          <ChoiceTiles
            value={String(widget.settings.upcomingDays ?? 7) as '7' | '30'}
            onChange={(days) =>
              setting({ upcomingDays: days === '7' ? 7 : 30 })
            }
            options={[
              { value: '7', label: '7 jours', icon: CalendarDays },
              { value: '30', label: '30 jours', icon: CalendarRange },
            ]}
          />
        </Part>
      )}
      {widget.type === 'owed' && <OwedSide {...props} />}
      {rule.accountTypes && <Accounts {...props} />}
      {rule.budgets && <Budgets {...props} />}
      {rule.envelopes && <Envelopes {...props} />}
    </>
  )
}

/** A group of settings: a small icon and a word above it. */
function Part({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: string
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 9 }}>
      <View
        style={{
          gap: 7,
          paddingHorizontal: 5,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Icon size={16} color={theme.muted} />
        <T size={15.5} weight={500} color={theme.muted}>
          {title}
        </T>
      </View>
      {children}
    </View>
  )
}

function OwedSide({ widget, onChange }: Props) {
  const theme = useTheme()
  return (
    <Part icon={Users} title="Côté">
      <ChoiceTiles
        value={widget.settings.owedSide ?? 'both'}
        onChange={(owedSide) =>
          onChange({ settings: { ...widget.settings, owedSide } })
        }
        options={[
          { value: 'both', label: 'Les deux', icon: ArrowLeftRight },
          {
            value: 'owed_to_me',
            label: 'On me doit',
            icon: HandCoins,
            color: theme.good,
          },
          { value: 'i_owe', label: 'Je dois', icon: Undo2, color: theme.amber },
        ]}
      />
    </Part>
  )
}

/** The accounts an element may show, each with its eye. */
function Accounts({ widget, onChange, onDragging }: Props) {
  const theme = useTheme()
  const isOn = useModules()
  const { data } = useQuery(accountsQuery)
  const types = ELEMENT_RULES[widget.type].accountTypes ?? []
  const chosen = widget.accountIds
  // An archived account, or one of a kind switched off (#983), is not
  // offered, unless it is still chosen.
  const accounts = (data ?? []).filter(({ id, type, archivedAt }) => {
    const module = moduleOfAccountType(type)
    return (
      types.includes(type) &&
      (!module || isOn(module)) &&
      (archivedAt === null || chosen?.includes(id))
    )
  })
  return (
    <Part icon={Wallet} title="Comptes">
      <Choice
        value={chosen}
        // « Mon ordre » on Soldes: the accounts are put in order by hand.
        sortable={
          widget.type === 'balances' &&
          (widget.settings.balancesSort ?? 'order') === 'order'
        }
        onChange={(accountIds) => onChange({ accountIds })}
        onDragging={onDragging}
        items={accounts.map(({ id, name, type }) => ({
          id,
          name,
          ...accountDisc(type, theme),
        }))}
      />
    </Part>
  )
}

/**
 * The month's budget lines, each with its eye, put in order by hand. Until
 * something changes, the shown ones are those flagged « suivre pendant le
 * mois » (`null`); after, exactly the chosen ones, in their order (all of
 * them too, never back to `null`).
 */
function Budgets({ widget, onChange, onDragging }: Props) {
  const theme = useTheme()
  const { data } = useQuery(budgetsQuery(true))
  const lines = data?.items ?? []
  const items = lines.map((line) => ({
    id: line.categoryId,
    name: line.name,
    icon: categoryIcon(line.icon),
    color: line.color,
  }))
  const tracked = lines
    .filter((line) => line.tracked)
    .map((line) => line.categoryId)
  return (
    <Part icon={ShoppingCart} title="Budgets">
      {data && lines.length === 0 ? (
        <View style={{ gap: 12 }}>
          <T size={17} color={theme.muted} style={{ paddingHorizontal: 5 }}>
            Aucun budget ce mois-ci
          </T>
          <Button
            icon={Plus}
            label="Ajouter un budget"
            onPress={() => openTrackedBudget(true)}
          />
        </View>
      ) : (
        <Choice
          value={widget.categoryIds ?? tracked}
          sortable
          onChange={(ids) =>
            onChange({ categoryIds: ids ?? items.map((item) => item.id) })
          }
          onDragging={onDragging}
          items={items}
        />
      )}
    </Part>
  )
}

function Envelopes({ widget, onChange, onDragging }: Props) {
  const { data } = useQuery(envelopesQuery)
  return (
    <Part icon={PiggyBank} title="Enveloppes">
      <Choice
        value={widget.envelopeIds}
        onChange={(envelopeIds) => onChange({ envelopeIds })}
        onDragging={onDragging}
        items={(data ?? [])
          .filter((envelope) => !envelope.archived)
          .map(({ id, name, icon }) => ({
            id,
            name,
            icon: categoryIcon(icon ?? 'piggy-bank'),
            color: null,
          }))}
      />
    </Part>
  )
}
