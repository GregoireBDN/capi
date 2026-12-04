import {
  Button,
  CategoryIcon,
  cn,
  ConfirmDialog,
  Field,
  FieldError,
  FieldLabel,
  Input,
  Label,
  SETTING_GROUP_CLASS,
  SETTING_ROW_CLASS,
  Sheet,
  SheetBar,
  SheetContent,
  Switch,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckIcon,
  ChevronDownIcon,
  Clock3Icon,
  EyeOffIcon,
  PencilIcon,
  PlusIcon,
} from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import type {
  CategoryDto,
  SharedBudgetMonthDto,
  SharedLineDto,
  SharedOperationDto,
} from '#/api/types.gen'
import { AmountField } from '#/components/amount/AmountField'
import {
  centsToInput,
  parseEurosToCents,
  targetError,
} from '#/components/budget/amount'
import { IconPicker } from '#/components/categories/IconPicker'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
  FormSheetMoreActions,
} from '#/components/sheets/form-sheet'
import { formatMonth } from '#/lib/calendar'
import { formatCalendarDate, formatCents, formatWholeEuros } from '#/lib/money'
import { DuoBar, MEMBER_COLOR } from './DuoBar'
import {
  afterSharedBudgetChanged,
  createSharedLine,
  endSharedLine,
  mapSharedLine,
  sharedBudgetErrorMessage,
  sharedLineQuery,
  updateSharedLine,
} from './queries'

const NAME_MAX = 40

type CategoryIconName = NonNullable<SharedLineDto['icon']>

interface LineValues {
  name: string
  icon: CategoryIconName
  targetCents: number
}

/** A member's initial on their colour. */
function Monogram({
  member,
  name,
}: {
  member: 'me' | 'partner'
  name: string
}) {
  return (
    <span
      aria-hidden
      className="grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-white"
      style={{ background: MEMBER_COLOR[member] }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  )
}

function Operations({
  operations,
}: {
  operations: readonly SharedOperationDto[]
}) {
  if (operations.length === 0) {
    return <p className="text-muted-foreground px-3 pb-2 text-sm">Aucune</p>
  }
  return (
    <ul className="space-y-1 px-3 pb-2">
      {operations.map((op, index) => (
        <li
          key={`${op.bookedOn}-${index}`}
          className="flex items-baseline gap-2 text-sm"
        >
          <span className="text-muted-foreground w-14 shrink-0 tabular-nums">
            {formatCalendarDate(op.bookedOn).replace(/ \d{4}$/, '')}
          </span>
          <span className="min-w-0 flex-1 truncate">{op.label}</span>
          <span className="shrink-0 tabular-nums">
            {formatCents(op.amountCents)}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** A line's name, icon and target: adding one, or changing it. */
function LineForm({
  id,
  line,
  onSubmit,
}: {
  id: string
  line?: SharedLineDto
  onSubmit: (values: LineValues) => void
}) {
  const [name, setName] = useState(line?.name ?? '')
  const [icon, setIcon] = useState<CategoryIconName>(
    line?.icon ?? 'shopping-cart',
  )
  const [amount, setAmount] = useState(
    line ? centsToInput(line.targetCents) : '',
  )
  const [submitted, setSubmitted] = useState(false)
  const amountError = targetError(amount)
  const nameError = name.trim() === '' ? 'Un nom' : null
  return (
    <form
      id={id}
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        setSubmitted(true)
        if (amountError || nameError) return
        onSubmit({
          name: name.trim(),
          icon,
          targetCents: parseEurosToCents(amount)!,
        })
      }}
    >
      <Field data-invalid={submitted && nameError !== null}>
        <FieldLabel htmlFor={`${id}-name`}>Nom</FieldLabel>
        <Input
          id={`${id}-name`}
          value={name}
          maxLength={NAME_MAX}
          placeholder="Courses"
          onChange={(event) => setName(event.target.value)}
        />
        {submitted && nameError && <FieldError>{nameError}</FieldError>}
      </Field>
      <Field data-invalid={submitted && amountError !== null}>
        <FieldLabel htmlFor={`${id}-amount`}>Objectif par mois</FieldLabel>
        <AmountField
          id={`${id}-amount`}
          placeholder="500"
          value={amount}
          onValueChange={setAmount}
        />
        {submitted && amountError && <FieldError>{amountError}</FieldError>}
      </Field>
      <IconPicker
        value={icon}
        onChange={(next) => setIcon(next as CategoryIconName)}
        label="Icône"
        color={line?.color ?? 'var(--primary)'}
      />
    </form>
  )
}

/** Adds a line to a shared budget, from the month shown on. */
export function SharedLineEditor({
  budgetId,
  month,
  open,
  onOpenChange,
}: {
  budgetId: string
  month: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const id = useId()
  const create = useMutation({
    mutationFn: (values: LineValues) =>
      createSharedLine({ budgetId, month, ...values }),
    onSuccess: async () => {
      onOpenChange(false)
      await afterSharedBudgetChanged(queryClient)
    },
    onError: (error) => toast.error(sharedBudgetErrorMessage(error)),
  })
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        <SheetBar
          title="Nouvelle ligne"
          description={`À partir de ${formatMonth(month).toLowerCase()}`}
          action={
            <Button
              type="submit"
              form={`${id}-form`}
              iconOnly
              aria-label="Ajouter"
              loading={create.isPending}
            >
              <CheckIcon />
            </Button>
          }
        />
        <FormSheetBody>
          {open && (
            <LineForm id={`${id}-form`} onSubmit={(v) => create.mutate(v)} />
          )}
        </FormSheetBody>
      </SheetContent>
    </Sheet>
  )
}

type Screen = 'main' | 'categories' | 'edit'

/**
 * A shared line's sheet (#562): the bar, each member's part (the other's
 * operations only when they share them), the user's own categories that
 * fill it and whether the other reads their operations, then changing the
 * line.
 */
export function SharedLineSheet({
  data,
  line,
  categories,
  onOpenChange,
}: {
  data: SharedBudgetMonthDto
  line: SharedLineDto | null
  categories: readonly CategoryDto[]
  onOpenChange: (open: boolean) => void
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
            onClose={() => onOpenChange(false)}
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
  onClose,
}: {
  data: SharedBudgetMonthDto
  line: SharedLineDto
  categories: readonly CategoryDto[]
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const id = useId()
  const [screen, setScreen] = useState<Screen>('main')
  const [open, setOpen] = useState<'me' | 'partner' | null>(null)
  const [picked, setPicked] = useState<string[]>(line.categoryIds)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const detail = useQuery(sharedLineQuery(line.id, data.month))
  const partner = data.members.find((m) => m.member === 'partner')!
  const expense = categories.filter(
    (c) => c.kind === 'expense' && !c.archivedAt,
  )
  const mine = expense.filter((c) => line.categoryIds.includes(c.id))
  const monthText = formatMonth(data.month).toLowerCase()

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
  const update = useMutation({
    mutationFn: (values: LineValues) =>
      updateSharedLine({
        lineId: line.id,
        month: data.month,
        ...values,
      }),
    onSuccess: async () => {
      onClose()
      await done()
    },
    onError: (error) => toast.error(sharedBudgetErrorMessage(error)),
  })
  const end = useMutation({
    mutationFn: () => endSharedLine(line.id, data.month),
    onSuccess: async () => {
      setConfirmEnd(false)
      onClose()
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
  if (screen === 'edit') {
    return (
      <>
        <SheetBar
          title={line.name}
          description={`À partir de ${monthText}`}
          onBack={back}
          action={
            <Button
              type="submit"
              form={`${id}-edit`}
              iconOnly
              aria-label="Enregistrer"
              loading={update.isPending}
            >
              <CheckIcon />
            </Button>
          }
        />
        <FormSheetBody>
          <LineForm
            id={`${id}-edit`}
            line={line}
            onSubmit={(v) => update.mutate(v)}
          />
          <FormSheetMoreActions>
            <Button
              variant="danger"
              outline
              onClick={() => setConfirmEnd(true)}
            >
              Arrêter la ligne
            </Button>
          </FormSheetMoreActions>
        </FormSheetBody>
        <ConfirmDialog
          open={confirmEnd}
          onOpenChange={setConfirmEnd}
          title={`Arrêter ${line.name} ?`}
          description={`Plus de ligne à partir de ${monthText}, pour vous deux. Les mois précédents la gardent.`}
          confirmLabel="Arrêter"
          variant="danger"
          loading={end.isPending}
          onConfirm={() => end.mutate()}
        />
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
            onClick={() => setScreen('edit')}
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
              <li key={row.member} className="glass-card rounded-card">
                <button
                  type="button"
                  disabled={!expandable}
                  aria-expanded={expandable ? expanded : undefined}
                  onClick={() => setOpen(expanded ? null : row.member)}
                  className="flex w-full items-center gap-3 p-3 text-left disabled:cursor-default"
                >
                  <Monogram member={row.member} name={row.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{row.name}</span>
                    {row.until && (
                      <span className="text-muted-foreground flex items-center gap-1 text-xs">
                        <Clock3Icon aria-hidden className="size-3" />
                        jusqu’au {Number(row.until.slice(8, 10))}
                      </span>
                    )}
                  </span>
                  <b className="tabular-nums">{formatWholeEuros(row.cents)}</b>
                  {row.hidden ? (
                    <EyeOffIcon
                      role="img"
                      aria-label="Détail non partagé"
                      className="text-muted-foreground size-5"
                    />
                  ) : (
                    <ChevronDownIcon
                      aria-hidden
                      className={cn(
                        'text-muted-foreground size-5 transition-transform',
                        expanded && 'rotate-180',
                      )}
                    />
                  )}
                </button>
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
                className="glass-card inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm"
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
