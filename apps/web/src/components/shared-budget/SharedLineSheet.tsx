import {
  Button,
  CategoryIcon,
  cn,
  Label,
  SETTING_GROUP_CLASS,
  SETTING_ROW_CLASS,
  Sheet,
  SheetBar,
  SheetContent,
  Switch,
  useIsMobile,
  IconDisc,
  ItemRow,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckIcon,
  Clock3Icon,
  EyeOffIcon,
  PencilIcon,
  PlusIcon,
} from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from '#/lib/toast'
import type {
  CategoryDto,
  SharedBudgetMonthDto,
  SharedLineDto,
} from '#/api/types.gen'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { formatWholeEuros } from '@capi/shared/money'
import { DuoBar, MEMBER_COLOR } from './DuoBar'
import {
  afterSharedBudgetChanged,
  mapSharedLine,
  sharedBudgetErrorMessage,
  sharedLineQuery,
} from './queries'

import { Operations } from './SharedLineForm'

type Screen = 'main' | 'categories'

/**
 * A shared line's sheet (#562): the bar, each member's part (the other's
 * operations only when they share them), the user's own categories that
 * fill it and whether the other reads their operations. The pencil opens
 * the line's form in its place.
 */
export function SharedLineSheet({
  data,
  line,
  categories,
  onOpenChange,
  onEdit,
}: {
  data: SharedBudgetMonthDto
  line: SharedLineDto | null
  categories: readonly CategoryDto[]
  onOpenChange: (open: boolean) => void
  /** The pencil: the line's form takes this panel's place (#1267). */
  onEdit: (line: SharedLineDto) => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={line !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        {line && (
          <LineContent
            key={line.id}
            data={data}
            line={line}
            categories={categories}
            onEdit={() => onEdit(line)}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function LineContent({
  data,
  line,
  categories,
  onEdit,
}: {
  data: SharedBudgetMonthDto
  line: SharedLineDto
  categories: readonly CategoryDto[]
  onEdit: () => void
}) {
  const queryClient = useQueryClient()
  const id = useId()
  const [screen, setScreen] = useState<Screen>('main')
  const [open, setOpen] = useState<'me' | 'partner' | null>(null)
  const [picked, setPicked] = useState<string[]>(line.categoryIds)
  const detail = useQuery(sharedLineQuery(line.id, data.month))
  const partner = data.members.find((m) => m.member === 'partner')!
  const expense = categories.filter(
    (c) => c.kind === 'expense' && !c.archivedAt,
  )
  const mine = expense.filter((c) => line.categoryIds.includes(c.id))

  const done = async () => {
    await afterSharedBudgetChanged(queryClient)
  }
  const map = useMutation({
    mutationFn: (values: { categoryIds: string[]; shareDetail: boolean }) =>
      mapSharedLine({ lineId: line.id, ...values }),
    onSuccess: async () => {
      setScreen('main')
      await done()
    },
    onError: (error) => toast.error(sharedBudgetErrorMessage(error)),
  })

  const back = screen !== 'main' ? () => setScreen('main') : undefined
  if (screen === 'categories') {
    return (
      <>
        <SheetBar
          title="Vos catégories"
          description={line.name}
          onBack={back}
          action={
            <Button
              iconOnly
              aria-label="Enregistrer"
              loading={map.isPending}
              onClick={() =>
                map.mutate({
                  categoryIds: picked,
                  shareDetail: line.shareDetail,
                })
              }
            >
              <CheckIcon />
            </Button>
          }
        />
        <FormSheetBody>
          <div
            role="group"
            aria-label="Vos catégories"
            className={SETTING_GROUP_CLASS}
          >
            {expense.map((category) => {
              const checked = picked.includes(category.id)
              return (
                <button
                  key={category.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() =>
                    setPicked((ids) =>
                      checked
                        ? ids.filter((x) => x !== category.id)
                        : [...ids, category.id],
                    )
                  }
                  className={cn(
                    SETTING_ROW_CLASS,
                    'gap-2.5',
                    checked &&
                      'bg-[color-mix(in_srgb,var(--primary)_8%,var(--card))]',
                  )}
                >
                  <CategoryIcon icon={category.icon} color={category.color} />
                  <span className="min-w-0 flex-1 truncate py-2 text-left">
                    {category.name}
                  </span>
                  <CheckIcon
                    aria-hidden
                    className={cn(
                      'text-primary size-[0.8rem] shrink-0',
                      !checked && 'invisible',
                    )}
                  />
                </button>
              )
            })}
          </div>
        </FormSheetBody>
      </>
    )
  }
  const rows = [
    {
      member: 'me' as const,
      name: 'Vous',
      cents: line.meCents,
      operations: detail.data?.mine ?? null,
      hidden: false,
      until: null as string | null,
    },
    {
      member: 'partner' as const,
      name: partner.name,
      cents: line.partnerCents,
      operations: detail.data?.partner ?? null,
      hidden: !line.partnerShares,
      until: partner.status === 'partial' ? partner.dataUntil : null,
    },
  ]
  return (
    <>
      <SheetBar
        title={
          <span className="inline-flex items-center gap-2">
            <CategoryIcon icon={line.icon} color={line.color} />
            <span className="min-w-0">{line.name}</span>
          </span>
        }
        description={`${formatWholeEuros(line.spentCents)} sur ${formatWholeEuros(line.targetCents)}`}
        action={
          <Button
            variant="secondary"
            ghost
            iconOnly
            aria-label="Modifier la ligne"
            onClick={onEdit}
          >
            <PencilIcon />
          </Button>
        }
      />
      <FormSheetBody>
        <DuoBar
          meCents={line.meCents}
          partnerCents={line.partnerCents}
          targetCents={line.targetCents}
          paceCents={line.paceCents}
        />
        <ul className="space-y-2">
          {rows.map((row) => {
            const expandable = !row.hidden
            const expanded = open === row.member
            return (
              <li key={row.member} className="card-surface rounded-card">
                <ItemRow
                  disabled={!expandable}
                  open={expandable ? expanded : undefined}
                  onClick={() => setOpen(expanded ? null : row.member)}
                  className="rounded-card p-3 disabled:cursor-default disabled:hover:bg-transparent"
                  leading={
                    <IconDisc
                      color={MEMBER_COLOR[row.member]}
                      monogram={row.name}
                    />
                  }
                  title={row.name}
                  subtitle={
                    row.until && (
                      <>
                        <Clock3Icon aria-hidden />
                        jusqu’au {Number(row.until.slice(8, 10))}
                      </>
                    )
                  }
                  amount={formatWholeEuros(row.cents)}
                  chevron={row.hidden ? 'none' : undefined}
                  trailing={
                    row.hidden && (
                      <EyeOffIcon
                        role="img"
                        aria-label="Détail non partagé"
                        className="text-muted-foreground size-5"
                      />
                    )
                  }
                />
                {expanded && row.operations && (
                  <Operations operations={row.operations} />
                )}
              </li>
            )
          })}
        </ul>

        <div className="space-y-2">
          <p className="text-muted-foreground text-sm">Vos catégories</p>
          <div className="flex flex-wrap gap-2">
            {mine.map((category) => (
              <span
                key={category.id}
                className="card-surface inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm"
              >
                <CategoryIcon
                  icon={category.icon}
                  color={category.color}
                  size="sm"
                />
                {category.name}
              </span>
            ))}
            <Button
              size="sm"
              variant="secondary"
              ghost
              iconStart={mine.length === 0 ? <PlusIcon /> : <PencilIcon />}
              onClick={() => {
                setPicked(line.categoryIds)
                setScreen('categories')
              }}
            >
              {mine.length === 0 ? 'Choisir' : 'Modifier'}
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <Label htmlFor={`${id}-share`} className="font-normal">
            Montrer mes opérations à {partner.name}
          </Label>
          <Switch
            id={`${id}-share`}
            checked={line.shareDetail}
            disabled={line.categoryIds.length === 0 || map.isPending}
            onCheckedChange={(shareDetail) =>
              map.mutate({ categoryIds: line.categoryIds, shareDetail })
            }
          />
        </div>
      </FormSheetBody>
    </>
  )
}
