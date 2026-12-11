import {
  Spinner,
  Button,
  cn,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Label,
  Input,
  Sheet,
  SheetBar,
  SheetBarAction,
  SheetContent,
  Switch,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRightLeftIcon,
  BanIcon,
  PencilIcon,
  CheckIcon,
  RotateCcwIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type {
  CategoryDto,
  RecurringCadence,
  RecurringItemDto,
  UpdateRecurringItemDto,
} from '#/api/types.gen'
import { AmountField } from '#/components/amount/AmountField'
import { centsToInput, parseEurosToCents } from '#/components/budget/amount'
import { CategoryField } from '#/components/categories/CategoryPicker'
import { CHIP_CLASS, CHIP_ON } from '#/components/expenses/manual-fields'
import { formatCents } from '#/lib/money'
import {
  CADENCE_LABELS,
  CADENCE_PER_YEAR,
  CADENCE_SHORT_LABELS,
  CADENCES,
  formatAmountPerPeriod,
  formatChargedAfterEnd,
  formatDayMonth,
  formatEnd,
  formatPrepaid,
  formatPriceChange,
} from './format'
import { RecurringShareSection } from '#/components/owed/RecurringShareSection'
import { PrepaidTermControl } from './PrepaidTermControl'
import {
  afterRecurringChanged,
  confirmedMessage,
  recurringErrorMessage,
  undoableRecurringToast,
  updateRecurringItem,
} from './queries'
import { RecurringHistory } from './RecurringHistory'
import {
  KEY,
  KEY_CAPTION,
  KEY_SLOT,
  ProofKey,
  useProofId,
} from './CancellationProof'
import { SectionTiles, sectionOf } from './SectionTiles'
import type { RecurringSection } from './SectionTiles'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  SheetScroll,
} from '#/components/sheets/form-sheet'

const NAME_MAX = 255
const NOTES_MAX = 1000

/** Categories offered first, in « Les plus utilisées » (#279). */
const USUAL_SLUGS: Record<RecurringItemDto['direction'], readonly string[]> = {
  debit: [
    'subscriptions',
    'rent',
    'insurance',
    'telecom',
    'energy',
    'transport',
  ],
  credit: ['salary', 'refunds'],
}

/** The usual categories of the item's direction, shown first (#279). */
export function usualCategoryIds(
  categories: readonly CategoryDto[],
  direction: RecurringItemDto['direction'],
): string[] {
  return USUAL_SLUGS[direction].flatMap((slug) =>
    categories
      .filter((category) => category.slug === slug)
      .map((category) => category.id),
  )
}

interface RecurringEditorProps {
  item: RecurringItemDto | null
  onOpenChange: (open: boolean) => void
  categories: readonly CategoryDto[]
  today: string
  /** Opens « Résilier » (or the end date of a cancelled item) for `item`. */
  onEnd: (item: RecurringItemDto) => void
  /** Opens « Changer d'offre » for `item` (#914). */
  onChangePlan?: (item: RecurringItemDto) => void
}

/**
 * Edits a recurring item: its section (Abonnement · Charge fixe · Variable,
 * #767), name, amount (the owner's, else the detected one), category,
 * cadence, notes;
 * confirms, dismisses or restores it; cancels (« Résilier ») or reactivates
 * a confirmed debit; links to its transactions. A bottom sheet on phones, a
 * side sheet otherwise.
 */
export function RecurringEditor({
  item,
  onOpenChange,
  categories,
  today,
  onEnd,
  onChangePlan,
}: RecurringEditorProps) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const id = useId()
  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [section, setSection] = useState<RecurringSection>('fixed')
  /** The owner's amount as typed; empty follows the detection (#767). */
  const [amount, setAmount] = useState('')
  const [createsExpected, setCreatesExpected] = useState(true)
  const [cadence, setCadence] = useState<RecurringCadence>('monthly')
  const [notes, setNotes] = useState('')
  const [termMonths, setTermMonths] = useState<number | null>(null)

  // Fresh form on every opening.
  useEffect(() => {
    if (!item) return
    setName(item.name)
    setCategoryId(item.categoryId ?? '')
    setSection(sectionOf(item))
    setAmount(
      item.amountOverrideCents === null
        ? ''
        : centsToInput(item.amountOverrideCents),
    )
    setCreatesExpected(item.createsExpected)
    setCadence(item.cadence)
    setNotes(item.notes ?? '')
    setTermMonths(item.termMonths)
  }, [item])

  const save = useMutation({
    mutationFn: (body: UpdateRecurringItemDto) =>
      updateRecurringItem(item!.id, body),
    onSuccess: async (saved, body) => {
      toast.success(
        body.status === 'confirmed'
          ? confirmedMessage(saved)
          : body.status === 'dismissed'
            ? `${saved.name} ignoré`
            : body.status === 'suggested'
              ? `${saved.name} remis dans les suggestions`
              : `${saved.name} enregistré`,
      )
      onOpenChange(false)
      await afterRecurringChanged(queryClient)
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })

  const reactivate = useMutation({
    mutationFn: () => updateRecurringItem(item!.id, { endedOn: null }),
    onSuccess: (saved) => {
      const previous = { endedOn: item!.endedOn }
      onOpenChange(false)
      undoableRecurringToast(
        queryClient,
        `${saved.name} réactivé`,
        saved.id,
        previous,
      )
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })
  const pending = save.isPending || reactivate.isPending
  const [proofId, setProofId] = useProofId(item)

  const nameError = name.trim() === '' ? 'Indiquez un nom.' : null
  const amountCents = amount.trim() === '' ? null : parseEurosToCents(amount)
  const amountError =
    amount.trim() !== '' && (amountCents === null || amountCents <= 0)
      ? 'Indiquez un montant.'
      : null

  function fields(): UpdateRecurringItemDto {
    return {
      name: name.trim(),
      categoryId: categoryId || null,
      ...(item!.direction === 'debit' && {
        isFixedCost: section !== 'variable',
        isSubscription: section === 'subscription',
      }),
      // A prepaid item is priced by its payment (#767).
      ...(termMonths === null &&
        amountCents !== item!.amountOverrideCents && { amountCents }),
      ...(createsExpected !== item!.createsExpected && { createsExpected }),
      // A prepaid item renews by its term: its cadence is left alone.
      ...(termMonths === null && { cadence }),
      ...(termMonths !== item!.termMonths && { termMonths }),
      notes: notes.trim() || null,
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (nameError || amountError) return
    save.mutate(fields())
  }

  // The summary follows the amount being typed, before it is saved (#767).
  const shown =
    item && item.termMonths === null && amountCents !== null && !amountError
      ? {
          ...item,
          typicalAmountCents: amountCents,
          amountType: 'fixed' as const,
          yearlyCostCents: amountCents * CADENCE_PER_YEAR[item.cadence],
        }
      : item
  const end = item ? formatEnd(item, today) : null
  const chargedAfterEnd = item ? formatChargedAfterEnd(item, today) : null
  // « Résilier » is for debits; credits would « Arrêter » (later).
  const canEnd =
    item?.status === 'confirmed' &&
    item.direction === 'debit' &&
    item.endedOn === null

  return (
    <Sheet open={item !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        onOpenAutoFocus={(event) => {
          // On a phone, opening must not pop the keyboard up over the
          // summary: focus the sheet, not the name field.
          if (!isMobile) return
          event.preventDefault()
          ;(event.currentTarget as HTMLElement | null)?.focus()
        }}
        className={isMobile ? FORM_SHEET_SCREEN : 'overflow-y-auto'}
      >
        {item && (
          <>
            <SheetBar
              title={item.name}
              action={
                <SheetBarAction
                  type="submit"
                  form={`${id}-form`}
                  label="Enregistrer"
                  loading={save.isPending}
                  disabled={reactivate.isPending}
                />
              }
            />
            <SheetScroll>
              <div className="space-y-1 px-4 pb-4">
                {/* The summary first (#279): how much, when next, per year. */}
                <p className="text-2xl font-semibold tabular-nums">
                  {item.direction === 'credit' ? '+' : ''}
                  {formatAmountPerPeriod(shown ?? item)}
                </p>
                <p className="text-muted-foreground text-[15px] leading-snug">
                  {item.termMonths
                    ? `${formatPrepaid(item)} le ${formatDayMonth(item.lastSeenDate, today)} · ${
                        item.renewalDate &&
                        (item.endedOn === null ||
                          item.renewalDate < item.endedOn)
                          ? `renouvellement le ${formatDayMonth(item.renewalDate, today)} · `
                          : ''
                      }`
                    : item.nextExpectedDate &&
                        (item.endedOn === null ||
                          item.nextExpectedDate < item.endedOn)
                      ? `Prochain le ${formatDayMonth(item.nextExpectedDate, today)} · `
                      : `Dernier le ${formatDayMonth(item.lastSeenDate, today)} · `}
                  {formatCents((shown ?? item).yearlyCostCents)} par an ·{' '}
                  {item.accountName}
                </p>
                {/* What the row shows only as an arrow (#545). */}
                {formatPriceChange(item, today) && (
                  <p
                    className={cn(
                      'flex items-center gap-1 text-sm font-medium',
                      (item.priceChangeCents ?? 0) > 0 ===
                        (item.direction === 'debit')
                        ? 'text-warning-foreground dark:text-warning'
                        : 'text-success-foreground dark:text-success',
                    )}
                  >
                    {(item.priceChangeCents ?? 0) > 0 ? (
                      <TrendingUpIcon aria-hidden="true" className="size-4" />
                    ) : (
                      <TrendingDownIcon aria-hidden="true" className="size-4" />
                    )}
                    {formatPriceChange(item, today)}
                  </p>
                )}
              </div>
              <form
                id={`${id}-form`}
                noValidate
                onSubmit={submit}
                className="space-y-4 px-4 pb-6"
              >
                {/* « A · Trois touches » (#948): the end day in big, then
                    Réactiver · Date · Preuve as round keys. */}
                {end && item.status === 'confirmed' && (
                  <div className="bg-card space-y-4 rounded-3xl p-4 shadow-md">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden
                        className={cn(
                          'grid size-13 shrink-0 place-items-center rounded-full [&_svg]:size-6',
                          chargedAfterEnd
                            ? 'bg-warning/20 text-warning-foreground dark:text-warning'
                            : 'bg-destructive/15 text-destructive',
                        )}
                      >
                        {chargedAfterEnd ? <TriangleAlertIcon /> : <BanIcon />}
                      </span>
                      {/* The day itself changes the date (the owner,
                          2026-12-11: no « Date » key). */}
                      <button
                        type="button"
                        aria-label={`${end} · modifier la date`}
                        disabled={pending}
                        onClick={() => onEnd(item)}
                        className="focus-visible:ring-ring/50 -m-1 min-w-0 rounded-xl p-1 text-left outline-none focus-visible:ring-[3px]"
                      >
                        <span
                          aria-hidden
                          className="flex items-center gap-1.5 text-xl font-semibold"
                        >
                          {formatDayMonth(item.endedOn!, today)}
                          <PencilIcon className="text-muted-foreground size-4" />
                        </span>
                        <span
                          className={cn(
                            'block text-sm',
                            chargedAfterEnd
                              ? 'text-warning-foreground dark:text-warning'
                              : 'text-muted-foreground',
                          )}
                        >
                          {chargedAfterEnd
                            ? `Prélevé le ${formatDayMonth(item.chargedAfterEnd!, today)}`
                            : item.ended
                              ? 'Résilié'
                              : 'Fin prévue'}
                        </span>
                      </button>
                    </div>
                    <div className="flex items-start justify-center gap-12">
                      <div className="flex flex-col items-center gap-1.5">
                        <span className={KEY_SLOT}>
                          <button
                            type="button"
                            aria-label="Réactiver"
                            disabled={pending}
                            className={cn(KEY, 'bg-muted text-foreground')}
                            onClick={() => reactivate.mutate()}
                          >
                            {reactivate.isPending ? (
                              <Spinner />
                            ) : (
                              <RotateCcwIcon aria-hidden />
                            )}
                          </button>
                        </span>
                        <span aria-hidden className={KEY_CAPTION}>
                          Réactiver
                        </span>
                      </div>
                      <ProofKey
                        item={item}
                        proofId={proofId}
                        disabled={pending}
                        onChange={setProofId}
                      />
                    </div>
                  </div>
                )}
                {item.direction === 'debit' && (
                  <SectionTiles value={section} onValueChange={setSection} />
                )}
                <Field data-invalid={nameError !== null}>
                  <FieldLabel htmlFor={`${id}-name`}>Nom</FieldLabel>
                  <Input
                    id={`${id}-name`}
                    value={name}
                    maxLength={NAME_MAX}
                    autoComplete="off"
                    aria-invalid={nameError !== null}
                    onChange={(event) => setName(event.target.value)}
                  />
                  {nameError && <FieldError>{nameError}</FieldError>}
                </Field>
                {termMonths === null && (
                  <Field data-invalid={amountError !== null}>
                    <FieldLabel htmlFor={`${id}-amount`}>Montant</FieldLabel>
                    <AmountField
                      id={`${id}-amount`}
                      // Empty: the detected amount, shown as the hint.
                      placeholder={centsToInput(item.detectedAmountCents)}
                      aria-invalid={amountError !== null}
                      value={amount}
                      onValueChange={(text) => setAmount(text)}
                    />
                    {amountError ? (
                      <FieldError>{amountError}</FieldError>
                    ) : (
                      // Empty, the field shows the detected amount itself.
                      amount !== '' && (
                        <FieldDescription className="flex items-center gap-2">
                          <span>
                            Détecté :{' '}
                            {item.minAmountCents !== item.maxAmountCents
                              ? '~ '
                              : ''}
                            {formatCents(item.detectedAmountCents)}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            ghost
                            variant="secondary"
                            iconStart={<RotateCcwIcon />}
                            onClick={() => setAmount('')}
                          >
                            Revenir
                          </Button>
                        </FieldDescription>
                      )
                    )}
                  </Field>
                )}
                {item.direction === 'debit' && (
                  <PrepaidTermControl
                    value={termMonths}
                    onChange={setTermMonths}
                    allowNone
                    amountCents={
                      item.termMonths
                        ? item.typicalAmountCents
                        : item.latestAmountCents
                    }
                  />
                )}
                {termMonths === null && (
                  <div className="space-y-1.5">
                    <p id={`${id}-cadence`} className="text-sm font-medium">
                      Fréquence
                    </p>
                    <ToggleGroup
                      type="single"
                      spacing={1.5}
                      aria-labelledby={`${id}-cadence`}
                      // Sized to their content, wrapping, start-aligned.
                      className="flex-wrap justify-start"
                      value={cadence}
                      onValueChange={(next) => {
                        if (next) setCadence(next as RecurringCadence)
                      }}
                    >
                      {CADENCES.map((value) => (
                        <ToggleGroupItem
                          key={value}
                          value={value}
                          aria-label={CADENCE_LABELS[value]}
                          className={cn(CHIP_CLASS, CHIP_ON)}
                        >
                          {CADENCE_SHORT_LABELS[value]}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                    <p className="text-muted-foreground text-xs">
                      Détectée :{' '}
                      {CADENCE_LABELS[item.detectedCadence].toLowerCase()}
                      {cadence !== item.detectedCadence
                        ? ' (vous l’avez changée)'
                        : ''}
                    </p>
                  </div>
                )}
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${id}-category`}
                    className="text-sm font-medium"
                  >
                    Catégorie
                  </label>
                  <CategoryField
                    id={`${id}-category`}
                    label="Catégorie"
                    categories={categories}
                    kinds={[item.direction === 'debit' ? 'expense' : 'income']}
                    preferred={usualCategoryIds(categories, item.direction)}
                    value={categoryId || null}
                    onPick={(picked) => {
                      setCategoryId(picked)
                      // Filed under Abonnements: shown there too (#767).
                      const slug = categories.find((c) => c.id === picked)?.slug
                      if (
                        item.direction === 'debit' &&
                        slug === 'subscriptions'
                      ) {
                        setSection('subscription')
                      }
                    }}
                    none={{
                      label: 'Sans catégorie',
                      selected: categoryId === '',
                      onPick: () => setCategoryId(''),
                    }}
                  />
                </div>
                {item.direction === 'debit' &&
                  termMonths === null &&
                  (cadence === 'monthly' || cadence === 'weekly') && (
                    <div className="flex items-start gap-3">
                      <Switch
                        id={`${id}-expected`}
                        checked={createsExpected}
                        onCheckedChange={setCreatesExpected}
                      />
                      <div className="space-y-0.5">
                        <Label
                          htmlFor={`${id}-expected`}
                          className="font-normal"
                        >
                          Créer l’opération à l’avance
                        </Label>
                        <p className="text-muted-foreground text-xs">
                          Le jour du prélèvement, remplacée au relevé.
                        </p>
                      </div>
                    </div>
                  )}
                {item.status === 'confirmed' && item.direction === 'debit' && (
                  <RecurringShareSection key={item.id} item={item} />
                )}
                <Field>
                  <FieldLabel htmlFor={`${id}-notes`}>Notes</FieldLabel>
                  <Textarea
                    id={`${id}-notes`}
                    rows={2}
                    maxLength={NOTES_MAX}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                  />
                  <FieldDescription>Facultatives.</FieldDescription>
                </Field>

                <RecurringHistory item={item} today={today} />
                <div className="grid gap-2 pt-2">
                  {item.status === 'suggested' && (
                    <Button
                      type="button"
                      variant="success"
                      iconStart={<CheckIcon />}
                      disabled={
                        save.isPending ||
                        nameError !== null ||
                        amountError !== null
                      }
                      onClick={() =>
                        save.mutate({ ...fields(), status: 'confirmed' })
                      }
                    >
                      Enregistrer et confirmer
                    </Button>
                  )}
                  {/* A new plan of the same subscription (#914). */}
                  {onChangePlan && item.direction === 'debit' && (
                    <Button
                      type="button"
                      outline
                      iconStart={<ArrowRightLeftIcon />}
                      disabled={pending}
                      onClick={() => onChangePlan(item)}
                    >
                      Changer d’offre
                    </Button>
                  )}
                  {/* Secondary actions on one discreet row. */}
                  <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
                    {canEnd && (
                      <Button
                        type="button"
                        variant="danger"
                        ghost
                        iconStart={<BanIcon />}
                        disabled={pending}
                        onClick={() => onEnd(item)}
                      >
                        Résilier
                      </Button>
                    )}
                    {item.status !== 'dismissed' ? (
                      <Button
                        type="button"
                        variant="secondary"
                        ghost
                        iconStart={<XIcon />}
                        disabled={save.isPending}
                        onClick={() => save.mutate({ status: 'dismissed' })}
                      >
                        Ignorer
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        outline
                        iconStart={<RotateCcwIcon />}
                        disabled={save.isPending}
                        onClick={() => save.mutate({ status: 'suggested' })}
                      >
                        Rétablir
                      </Button>
                    )}
                  </div>
                </div>
              </form>
            </SheetScroll>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
