import { Button, IconDisc, OptionRow, SETTING_GROUP_CLASS } from '@capi/ui'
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

/** The types to choose from: the kinds of a module off leave (#983). */
export function AccountTypePage({
  value,
  onPick,
}: {
  value: AccountType
  onPick: (type: AccountType) => void
}) {
  const shown = useAccountTypeShown()
  return (
    <SheetScroll className="px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div
        role="radiogroup"
        aria-label="Type"
        className="card-surface rounded-card overflow-hidden py-1.5"
      >
        {ACCOUNT_TYPE_OPTIONS.filter(({ type }) => shown(type)).map(
          ({ type, label }) => {
            const { icon: Icon, color } = ACCOUNT_TYPE_ICONS[type]
            return (
              <OptionRow
                key={type}
                tone="tint"
                selected={type === value}
                leading={
                  <IconDisc color={color} tone="tint" size="lg">
                    <Icon />
                  </IconDisc>
                }
                label={label}
                onClick={() => onPick(type)}
              />
            )
          },
        )}
      </div>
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
