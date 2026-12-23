import { Button, IconDisc, SETTING_GROUP_CLASS } from '@capi/ui'
import {
  ArchiveIcon,
  EyeOffIcon,
  HistoryIcon,
  RotateCcwIcon,
} from 'lucide-react'
import type { AccountType } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import {
  FORM_SHEET_KEY,
  FormSheetFooter,
  SheetScroll,
} from '#/components/sheets'
import { useAccountTypeShown } from '#/lib/modules'
import { ACCOUNT_TYPE_OPTIONS } from './account-form'
import { FactLine } from './FactLine'

/** The everyday accounts; the others are investments. */
const EVERYDAY: readonly AccountType[] = [
  'checking',
  'savings',
  'meal_voucher',
  'gift_card',
]

/** One group of the grid: a tile per type, in its colour. */
function TypeGroup({
  title,
  options,
  onPick,
}: {
  title: string
  options: typeof ACCOUNT_TYPE_OPTIONS
  onPick: (type: AccountType) => void
}) {
  if (options.length === 0) return null
  return (
    <section aria-label={title} className="space-y-2">
      <h3 className="px-1 text-[15px] font-semibold">{title}</h3>
      <div className="grid grid-cols-2 gap-2.5">
        {options.map(({ type, label }) => {
          const { icon: Icon, color } = ACCOUNT_TYPE_ICONS[type]
          return (
            <button
              key={type}
              type="button"
              onClick={() => onPick(type)}
              className="card-surface rounded-card focus-visible:ring-ring/50 flex min-h-[60px] items-center gap-2.5 px-3 text-left text-[15px] leading-tight font-medium break-normal transition-transform outline-none last:odd:col-span-2 focus-visible:ring-[3px] active:scale-[0.97] max-[359px]:gap-2 max-[359px]:px-2 max-[359px]:text-[13px]"
            >
              <IconDisc color={color} tone="tint" size="lg">
                <Icon />
              </IconDisc>
              {label}
            </button>
          )
        })}
      </div>
    </section>
  )
}

/**
 * « Quel compte ? » (#1276), what a new account starts from: its type decides
 * the rest of the form. The kinds of a module off leave (#983).
 */
export function AccountTypePage({
  onPick,
}: {
  onPick: (type: AccountType) => void
}) {
  const shown = useAccountTypeShown()
  const options = ACCOUNT_TYPE_OPTIONS.filter(({ type }) => shown(type))
  return (
    <SheetScroll className="space-y-5 px-4 pt-1.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <TypeGroup
        title="Au quotidien"
        options={options.filter(({ type }) => EVERYDAY.includes(type))}
        onPick={onPick}
      />
      <TypeGroup
        title="Placements"
        options={options.filter(({ type }) => !EVERYDAY.includes(type))}
        onPick={onPick}
      />
    </SheetScroll>
  )
}

/** What archiving does, before it is done. */
export function ArchiveAccountPage({
  loading,
  onArchive,
}: {
  loading: boolean
  onArchive: () => void
}) {
  return (
    <>
      <SheetScroll className="px-4 pt-1 pb-3">
        <ul className={SETTING_GROUP_CLASS}>
          <FactLine icon={EyeOffIcon} color="var(--chart-2)">
            Retiré des listes et des imports
          </FactLine>
          <FactLine icon={HistoryIcon} color="var(--chart-6)">
            Historique gardé
          </FactLine>
          <FactLine icon={RotateCcwIcon} color="var(--chart-1)">
            Réactivable quand vous voulez
          </FactLine>
        </ul>
      </SheetScroll>
      <FormSheetFooter>
        <Button
          type="button"
          className={FORM_SHEET_KEY}
          loading={loading}
          onClick={onArchive}
        >
          {!loading && <ArchiveIcon aria-hidden />}
          Archiver
        </Button>
      </FormSheetFooter>
    </>
  )
}
