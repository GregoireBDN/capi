import { cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownWideNarrowIcon,
  ArrowUpNarrowWideIcon,
  EyeIcon,
  EyeOffIcon,
  CalendarIcon,
  GripVerticalIcon,
  ShoppingCartIcon,
  PiggyBankIcon,
  UsersIcon,
  WalletIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { DashboardWidgetDto } from '#/api/types.gen'
import { AccountTypeBadge } from '#/components/transactions'
import { envelopesQuery } from '#/components/envelopes'
import { envelopesQuery as budgetLinesQuery } from '#/components/budget'
import { CategoryAvatar } from '#/components/categories'
import { useAccountTypeShown } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import { ELEMENTS } from './catalogue'
import { NoBudgetYet } from './NoBudgetYet'
import { reorder, useSortable } from '#/components/shared'

/** Shown or hidden: an eye, open in the primary colour, crossed out greyed. */
export function IconToggle({
  label,
  checked,
  onClick,
  children,
}: {
  label: string
  checked: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onClick}
      className={cn(
        'focus-visible:ring-ring grid size-[44px] shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 [&_svg]:size-[20px]',
        checked
          ? 'text-primary hover:bg-primary/10'
          : 'text-muted-foreground/60 hover:bg-muted/60',
      )}
    >
      {children}
    </button>
  )
}

export function ElementSettings({
  widget,
  onChange,
}: {
  widget: DashboardWidgetDto
  onChange: (values: Partial<DashboardWidgetDto>) => void
}) {
  const info = ELEMENTS[widget.type]
  const setting = (values: DashboardWidgetDto['settings']) =>
    onChange({ settings: { ...widget.settings, ...values } })
  const sort = widget.settings.balancesSort ?? 'order'
  // How it shows first, then what it shows.
  return (
    <>
      {widget.type === 'balances' && (
        <Section icon={<ArrowDownWideNarrowIcon />} title="Ordre">
          <ChoiceCards
            label="Ordre"
            value={sort}
            onChange={(balancesSort) => setting({ balancesSort })}
            options={[
              {
                value: 'order',
                label: 'Mon ordre',
                icon: <GripVerticalIcon />,
              },
              {
                value: 'desc',
                label: 'Décroissant',
                icon: <ArrowDownWideNarrowIcon />,
              },
              {
                value: 'asc',
                label: 'Croissant',
                icon: <ArrowUpNarrowWideIcon />,
              },
            ]}
          />
        </Section>
      )}
      {widget.type === 'upcoming_debits' && (
        <Section icon={<CalendarIcon />} title="Période">
          <ChoiceCards
            label="Jours"
            value={String(widget.settings.upcomingDays ?? 7)}
            onChange={(days) =>
              setting({ upcomingDays: Number(days) as 7 | 30 })
            }
            options={[
              { value: '7', label: '7 jours', icon: <Big>7</Big> },
              { value: '30', label: '30 jours', icon: <Big>30</Big> },
            ]}
          />
        </Section>
      )}
      {widget.type === 'owed' && (
        <Section icon={<UsersIcon />} title="Côté">
          <ChoiceCards
            label="Côté"
            value={widget.settings.owedSide ?? 'both'}
            onChange={(owedSide) => setting({ owedSide })}
            options={[
              {
                value: 'both',
                label: 'Les deux',
                icon: <Dots colors={['bg-success', 'bg-warning']} />,
              },
              {
                value: 'owed_to_me',
                label: 'On me doit',
                icon: <Dots colors={['bg-success']} />,
              },
              {
                value: 'i_owe',
                label: 'Je dois',
                icon: <Dots colors={['bg-warning']} />,
              },
            ]}
          />
        </Section>
      )}
      {info.accountTypes && (
        <Section icon={<WalletIcon />} title="Comptes">
          <AccountChoice
            types={info.accountTypes}
            value={widget.accountIds}
            // « Mon ordre » on Soldes: the accounts are dragged in order.
            sortable={widget.type === 'balances' && sort === 'order'}
            onChange={(accountIds) => onChange({ accountIds })}
          />
        </Section>
      )}
      {info.budgets && (
        <Section icon={<ShoppingCartIcon />} title="Budgets">
          <BudgetChoice
            value={widget.categoryIds ?? null}
            onChange={(categoryIds) => onChange({ categoryIds })}
          />
        </Section>
      )}
      {info.envelopes && (
        <Section icon={<PiggyBankIcon />} title="Enveloppes">
          <EnvelopeChoice
            value={widget.envelopeIds}
            onChange={(envelopeIds) => onChange({ envelopeIds })}
          />
        </Section>
      )}
    </>
  )
}

/** A group of settings: a small icon and a word above it. */
function Section({
  icon,
  title,
  children,
}: {
  icon: ReactNode
  title: string
  children: ReactNode
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-muted-foreground flex items-center gap-1.5 px-1 text-xs font-medium [&_svg]:size-3.5">
        <span aria-hidden>{icon}</span>
        {title}
      </h3>
      {children}
    </section>
  )
}

/** One choice among a few, as big cards: a picture and a word. */
function ChoiceCards<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string; icon: ReactNode }[]
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'grid gap-2',
        options.length === 3 ? 'grid-cols-3' : 'grid-cols-2',
      )}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'card-surface rounded-control focus-visible:ring-ring flex min-h-[4.2rem] flex-col items-center justify-center gap-1.5 px-1.5 py-2.5 text-center text-xs leading-tight font-medium break-normal outline-none focus-visible:ring-2 [&_svg]:size-[22px]',
              // A word never breaks inside (« Décroissant »): smaller on three.
              options.length === 3 && 'text-[0.68rem]',
              selected
                ? 'bg-primary/5 text-primary ring-primary ring-2'
                : 'text-muted-foreground hover:bg-muted/50',
            )}
          >
            <span aria-hidden className="grid h-[26px] place-items-center">
              {option.icon}
            </span>
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

function Big({ children }: { children: ReactNode }) {
  return <span className="text-lg leading-none font-semibold">{children}</span>
}

function Dots({ colors }: { colors: string[] }) {
  return (
    <span className="flex gap-1">
      {colors.map((color) => (
        <span key={color} className={cn('size-3.5 rounded-full', color)} />
      ))}
    </span>
  )
}

/** The accounts an element may show, each with its eye. */
function AccountChoice({
  types,
  value,
  sortable = false,
  onChange,
}: {
  types: readonly string[]
  value: string[] | null
  sortable?: boolean
  onChange: (value: string[] | null) => void
}) {
  const { data } = useQuery(accountsQuery)
  const shown = useAccountTypeShown()
  // An archived account, or one of a kind switched off (#983), is not
  // offered, unless it is still chosen.
  const accounts = (data ?? []).filter(
    (account) =>
      types.includes(account.type) &&
      shown(account.type) &&
      (account.archivedAt === null || value?.includes(account.id)),
  )
  return (
    <Choice
      value={value}
      sortable={sortable}
      onChange={onChange}
      items={accounts.map((account) => ({
        id: account.id,
        name: account.name,
        badge: <AccountTypeBadge type={account.type} />,
      }))}
    />
  )
}

/**
 * The month's budget lines, each with its eye, dragged in order (#495). Until
 * the owner changes something, the shown ones are those flagged « suivre
 * pendant le mois » (`null`); after, exactly the chosen ones, in their order
 * (all of them too, never back to `null`).
 */
function BudgetChoice({
  value,
  onChange,
}: {
  value: string[] | null
  onChange: (value: string[]) => void
}) {
  const { data } = useQuery(budgetLinesQuery(undefined, { all: true }))
  const lines = data?.items ?? []
  if (data && lines.length === 0) {
    return <NoBudgetYet />
  }
  const items = lines.map((line) => ({
    id: line.categoryId,
    name: line.name,
    badge: (
      <CategoryAvatar
        category={{ color: line.color, icon: line.icon }}
        className="size-[32px]"
      />
    ),
  }))
  const tracked = lines
    .filter((line) => line.tracked)
    .map((line) => line.categoryId)
  return (
    <Choice
      value={value ?? tracked}
      sortable
      onChange={(ids) => onChange(ids ?? items.map((item) => item.id))}
      items={items}
    />
  )
}

function EnvelopeChoice({
  value,
  onChange,
}: {
  value: string[] | null
  onChange: (value: string[] | null) => void
}) {
  const { data } = useQuery(envelopesQuery())
  const envelopes = (data ?? []).filter((envelope) => !envelope.archived)
  return (
    <Choice
      value={value}
      onChange={onChange}
      items={envelopes.map((envelope) => ({
        id: envelope.id,
        name: envelope.name,
        badge: (
          <span
            aria-hidden
            className="grid size-[32px] shrink-0 place-items-center"
          >
            <span
              className="size-3.5 rounded-full"
              style={{ background: envelope.color ?? 'var(--primary)' }}
            />
          </span>
        ),
      }))}
    />
  )
}

/**
 * Every item as a tile with an eye. All eyes open in the usual order is
 * « all » (`null`, so a new account shows by itself); closing one, or
 * dragging one elsewhere (`sortable`), keeps the shown ones chosen, in the
 * order of the list.
 */
function Choice({
  value,
  sortable = false,
  onChange,
  items,
}: {
  value: string[] | null
  sortable?: boolean
  onChange: (value: string[] | null) => void
  items: { id: string; name: string; badge: ReactNode }[]
}) {
  const shown = (id: string) => value === null || value.includes(id)
  // The chosen ones in their order, then the hidden ones.
  const ordered =
    value === null
      ? items
      : [
          ...value.flatMap((id) => items.find((item) => item.id === id) ?? []),
          ...items.filter((item) => !value.includes(item.id)),
        ]
  function save(list: typeof items, isShown: (id: string) => boolean) {
    const ids = list.map((item) => item.id).filter(isShown)
    const usual = items.map((item) => item.id).join()
    onChange(ids.length === items.length && ids.join() === usual ? null : ids)
  }
  const drag = useSortable({
    count: ordered.length,
    onMove: (from, to) => save(reorder(ordered, from, to), shown),
  })
  function toggle(id: string) {
    save(ordered, (itemId) => (itemId === id ? !shown(id) : shown(itemId)))
  }
  return (
    <ul className={cn('space-y-1.5', drag.dragging && 'select-none')}>
      {ordered.map((item, index) => {
        const on = shown(item.id)
        const row = drag.item(index)
        return (
          <li
            key={item.id}
            ref={sortable ? row.ref : undefined}
            style={sortable ? row.style : undefined}
            onClick={() => toggle(item.id)}
            className={cn(
              'card-surface rounded-control flex min-h-[3.2rem] cursor-pointer items-center gap-2 py-1 pr-0.5 pl-2.5 transition-opacity',
              sortable && 'pl-0.5',
              !on && 'bg-muted/40 shadow-none',
              sortable &&
                row.dragging &&
                'shadow-glass-lg ring-primary/50 ring-2',
            )}
          >
            {sortable && (
              <button
                type="button"
                aria-label={`Déplacer ${item.name}`}
                {...drag.handle(index)}
                onClick={(event) => event.stopPropagation()}
                className={cn(
                  'text-muted-foreground hover:text-foreground focus-visible:ring-ring grid h-[44px] w-[28px] shrink-0 cursor-grab touch-none place-items-center rounded-md outline-none focus-visible:ring-2 [&_svg]:size-[20px]',
                  row.dragging && 'text-primary cursor-grabbing',
                )}
              >
                <GripVerticalIcon aria-hidden />
              </button>
            )}
            <span
              className={cn(
                'flex min-w-0 flex-1 items-center gap-2.5',
                !on && 'opacity-45',
              )}
            >
              {item.badge}
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {item.name}
              </span>
            </span>
            <span onClick={(event) => event.stopPropagation()}>
              <IconToggle
                label={`Afficher ${item.name}`}
                checked={on}
                onClick={() => toggle(item.id)}
              >
                {on ? <EyeIcon /> : <EyeOffIcon />}
              </IconToggle>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
