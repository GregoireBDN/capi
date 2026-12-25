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
import {
  ACCOUNT_TYPE_OPTIONS,
  EVERYDAY_ACCOUNT_TYPES,
} from '@capi/shared/account-form'
import { FactLine } from './FactLine'

/** One group of the list: a key per type, one a line, in its colour. */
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
    <section aria-label={title} className="space-y-1.5">
      <h3 className="px-1 text-[15px] font-semibold">{title}</h3>
      <div className="grid gap-[6px]">
        {options.map(({ type, label }) => {
          const { icon: Icon, color } = ACCOUNT_TYPE_ICONS[type]
          return (
            <button
              key={type}
              type="button"
              onClick={() => onPick(type)}
              className="card-surface rounded-card focus-visible:ring-ring/50 flex min-h-[48px] items-center gap-3 px-3 text-left text-[16px] leading-tight font-medium transition-transform outline-none focus-visible:ring-[3px] active:scale-[0.98]"
            >
              <IconDisc color={color} tone="tint">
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
  only,
  onPick,
}: {
  /** « Ajouter un placement » (#1278): the investments alone. */
  only?: 'investments'
  onPick: (type: AccountType) => void
}) {
  const shown = useAccountTypeShown()
  const options = ACCOUNT_TYPE_OPTIONS.filter(({ type }) => shown(type))
  return (
    <SheetScroll className="space-y-3 px-4 pt-1 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      {!only && (
        <TypeGroup
          title="Au quotidien"
          options={options.filter(({ type }) =>
            EVERYDAY_ACCOUNT_TYPES.includes(type),
          )}
          onPick={onPick}
        />
      )}
      <TypeGroup
        title="Placements"
        options={options.filter(
          ({ type }) =>
            !EVERYDAY_ACCOUNT_TYPES.includes(type) &&
            // A crypto account is made from Crypto, not as a placement.
            !(only && type === 'crypto'),
        )}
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
