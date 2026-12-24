import {
  Button,
  SETTING_GROUP_CLASS,
  SettingRow,
  SettingSwitchRow,
} from '@capi/ui'
import { ArrowDownWideNarrowIcon, ZapIcon } from 'lucide-react'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import { FiltersSheet } from '#/components/month'
import {
  FilterOptionsList,
  filterValue,
  LIST_FILTERS,
  SortOptionsList,
} from './filter-options'
import type { ListFilter } from './filter-options'
import { chipFilterCount, SORT_LABELS } from '@capi/shared/transaction-search'
import type { TransactionsSearch } from '@capi/shared/transaction-search'

/** Sets one search param, `undefined` removing it. */
export type SetSearchParam = <TKey extends keyof TransactionsSearch>(
  key: TKey,
  value: TransactionsSearch[TKey] | undefined,
) => void

/** The lists of the panel: the filters', then the order's. */
export type PanelList = ListFilter | 'sort'

const ROWS: readonly ListFilter[] = ['account', 'category', 'kind']

interface FiltersPanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The list shown in place of the rows; null, the rows. */
  list: PanelList | null
  onListChange: (list: PanelList | null) => void
  search: TransactionsSearch
  set: SetSearchParam
  accounts: readonly AccountDto[]
  categories: readonly CategoryDto[]
  onClear: () => void
}

/** The panel's rows: the filters in one card, the order in its own. */
function FilterRows({
  search,
  set,
  accounts,
  categories,
  onListChange,
}: FiltersPanelProps) {
  return (
    <div className="space-y-3">
      <div className={SETTING_GROUP_CLASS}>
        {ROWS.map((filter) => {
          const { icon, label, empty } = LIST_FILTERS[filter]
          const chosen = filterValue(
            filter,
            search[filter],
            accounts,
            categories,
          )
          return (
            <SettingRow
              key={filter}
              icon={icon}
              // Set, in its value's colour; the room is for the name.
              color={chosen?.color}
              label={label}
              value={
                chosen ? (
                  <span className="text-foreground font-semibold">
                    {chosen.label}
                  </span>
                ) : (
                  empty
                )
              }
              onClick={() => onListChange(filter)}
            />
          )
        })}
        <SettingSwitchRow
          icon={ZapIcon}
          label="Exceptionnelles"
          checked={search.oneOff === true}
          onCheckedChange={(on) => set('oneOff', on || undefined)}
        />
      </div>
      <div className={SETTING_GROUP_CLASS}>
        <SettingRow
          icon={ArrowDownWideNarrowIcon}
          label="Tri"
          value={SORT_LABELS[search.sort ?? 'date_desc']}
          onClick={() => onListChange('sort')}
        />
      </div>
    </div>
  )
}

/** One list of the panel; a pick goes back to the rows. */
function PanelOptions({
  list,
  search,
  set,
  accounts,
  categories,
  onListChange,
}: FiltersPanelProps & { list: PanelList }) {
  if (list === 'sort')
    return (
      <SortOptionsList
        value={search.sort}
        onPick={(sort) => {
          set('sort', sort)
          onListChange(null)
        }}
      />
    )
  return (
    <FilterOptionsList
      filter={list}
      inPanel
      value={search[list] || undefined}
      accounts={accounts}
      categories={categories}
      onPick={(value) => {
        set(list, value)
        onListChange(null)
      }}
    />
  )
}

/**
 * The phone's « Filtres » (#1262: five rows were lost in a full screen): a
 * half-height sheet over the list, which follows each choice behind it.
 * « Effacer » sits at the end of the title, so nothing moves as it comes.
 */
export function FiltersPanel(props: FiltersPanelProps) {
  const { open, onOpenChange, list, onListChange, search, onClear } = props
  const label = list && (list === 'sort' ? 'Tri' : LIST_FILTERS[list].label)
  return (
    <FiltersSheet
      open={open}
      onOpenChange={onOpenChange}
      title={label ?? 'Filtres'}
      description={label ? `Choix : ${label}` : 'Filtres des opérations'}
      onBack={list ? () => onListChange(null) : undefined}
      tall={list === 'category'}
      action={
        !list &&
        chipFilterCount(search) > 0 && (
          <Button
            variant="secondary"
            ghost
            size="sm"
            className="text-primary pointer-coarse:touch-hitbox relative h-[40px] min-h-0 rounded-full"
            onClick={onClear}
          >
            Effacer
          </Button>
        )
      }
    >
      {list ? (
        <PanelOptions {...props} list={list} />
      ) : (
        <FilterRows {...props} />
      )}
    </FiltersSheet>
  )
}
