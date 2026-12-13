import {
  Button,
  cn,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  NativeSelect,
  NativeSelectOption,
  SegmentedControl,
  SegmentedControlItem,
  Switch,
} from '@capi/ui'
import { ChevronDownIcon, MinusIcon, PlusIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { AccountDto, RuleMatchType } from '#/api/types.gen'
import { AmountField } from '#/components/amount'
import type { AmountSign } from '#/components/amount'
import { describeAmount } from './describe'
import type { FormErrors, RuleForm } from './rule-form'

/** Largest amount a rule's condition takes (1 000 000 000 €). */
export const RULE_MAX_AMOUNT_CENTS = 100_000_000_000
export const MERCHANT_MAX = 255
/** Bounds of `priority` (API). */
export const PRIORITY_MIN = -1000
export const PRIORITY_MAX = 1000

/** A folded « Avancé » section, its summary beside the title when closed. */
export function Advanced({
  id,
  summary,
  children,
}: {
  id: string
  summary: string | null
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const contentRef = useRef<HTMLDivElement>(null)
  return (
    // Clipped to its own corners, so the hover fills the bordered shape.
    <div className="bg-muted/40 rounded-control overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          setOpen((current) => !current)
          // Opened: bring what it holds into view.
          if (!open) {
            requestAnimationFrame(() =>
              contentRef.current?.scrollIntoView({
                block: 'nearest',
                behavior: 'smooth',
              }),
            )
          }
        }}
        className="hover:bg-muted/60 focus-visible:ring-ring/50 flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium">Avancé</span>
          {!open && summary && (
            <span className="text-muted-foreground block text-xs break-words">
              {summary}
            </span>
          )}
        </span>
        <ChevronDownIcon
          aria-hidden
          className={cn(
            'text-muted-foreground size-[0.8rem] shrink-0 transition-transform motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
      </button>
      {open && (
        <div id={id} ref={contentRef} className="space-y-4 p-3">
          {children}
        </div>
      )}
    </div>
  )
}

/** Where the rule applies: how the label matches, the account, the amount. */
export function MatchConditions({
  id,
  form,
  errors,
  change,
  accountChoices,
  summary,
}: {
  id: string
  form: RuleForm
  errors: FormErrors
  change: (patch: Partial<RuleForm>) => void
  accountChoices: AccountDto[]
  summary: string | null
}) {
  return (
    <Advanced id={`${id}-conditions`} summary={summary}>
      <Field>
        <FieldLabel id={`${id}-match-type`}>Correspondance</FieldLabel>
        <SegmentedControl
          fullWidth
          aria-labelledby={`${id}-match-type`}
          value={form.matchType}
          onValueChange={(matchType: RuleMatchType) => change({ matchType })}
        >
          <SegmentedControlItem value="contains">Contient</SegmentedControlItem>
          <SegmentedControlItem value="regex">Expression</SegmentedControlItem>
        </SegmentedControl>
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-account`}>Compte</FieldLabel>
        <NativeSelect
          id={`${id}-account`}
          className="w-full"
          value={form.accountId}
          onChange={(event) => change({ accountId: event.target.value })}
        >
          <NativeSelectOption value="">Tous les comptes</NativeSelectOption>
          {accountChoices.map((account) => (
            <NativeSelectOption key={account.id} value={account.id}>
              {account.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field data-invalid={errors.amount ? true : undefined}>
        <FieldLabel id={`${id}-amount`}>Montant</FieldLabel>
        <SegmentedControl
          fullWidth
          aria-labelledby={`${id}-amount`}
          value={form.amountSign}
          onValueChange={(amountSign: AmountSign) =>
            change({ amountSign, keptAmounts: null })
          }
        >
          <SegmentedControlItem value="out">Sortie</SegmentedControlItem>
          <SegmentedControlItem value="in">Entrée</SegmentedControlItem>
        </SegmentedControl>
        {/* One field per row (#326 feedback): wide enough on phones. */}
        <div className="mt-2 space-y-3">
          <div className="space-y-1.5">
            <FieldLabel
              htmlFor={`${id}-min`}
              className="text-muted-foreground font-normal"
            >
              Au moins
            </FieldLabel>
            <AmountField
              id={`${id}-min`}
              placeholder="Pas de minimum"
              maxCents={RULE_MAX_AMOUNT_CENTS}
              value={form.minAmount}
              aria-invalid={errors.amount ? true : undefined}
              onValueChange={(minAmount) =>
                change({ minAmount, keptAmounts: null })
              }
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel
              htmlFor={`${id}-max`}
              className="text-muted-foreground font-normal"
            >
              Au plus
            </FieldLabel>
            <AmountField
              id={`${id}-max`}
              placeholder="Pas de maximum"
              maxCents={RULE_MAX_AMOUNT_CENTS}
              value={form.maxAmount}
              aria-invalid={errors.amount ? true : undefined}
              onValueChange={(maxAmount) =>
                change({ maxAmount, keptAmounts: null })
              }
            />
          </div>
        </div>
        {form.keptAmounts ? (
          <div className="space-y-2">
            <FieldDescription>
              Condition actuelle : {describeAmount(form.keptAmounts)}. Saisissez
              un montant pour la remplacer.
            </FieldDescription>
            <Button
              type="button"
              size="sm"
              outline
              variant="secondary"
              onClick={() => change({ keptAmounts: null })}
            >
              Retirer la condition de montant
            </Button>
          </div>
        ) : (
          <FieldDescription>
            {form.amountSign === 'out'
              ? 'Montant débité, bornes comprises.'
              : 'Montant crédité, bornes comprises.'}
          </FieldDescription>
        )}
        {errors.amount && <FieldError>{errors.amount}</FieldError>}
      </Field>
    </Advanced>
  )
}

/** What the rule also does: transfer account, merchant, switch, priority. */
export function OutcomeSettings({
  id,
  form,
  change,
  filesTransfers,
  destinationChoices,
  summary,
}: {
  id: string
  form: RuleForm
  change: (patch: Partial<RuleForm>) => void
  filesTransfers: boolean
  destinationChoices: AccountDto[]
  summary: string | null
}) {
  return (
    <Advanced id={`${id}-outcome`} summary={summary}>
      {filesTransfers && (
        <Field>
          <FieldLabel htmlFor={`${id}-destination`}>
            Compte de destination
          </FieldLabel>
          <NativeSelect
            id={`${id}-destination`}
            className="w-full"
            value={form.counterpartAccountId}
            onChange={(event) =>
              change({ counterpartAccountId: event.target.value })
            }
          >
            <NativeSelectOption value="">Aucun</NativeSelectOption>
            {destinationChoices.map((account) => (
              <NativeSelectOption key={account.id} value={account.id}>
                {account.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldDescription>
            Les virements classés par cette règle sont liés à ce compte : ceux
            vers un placement comptent dans son montant investi.
          </FieldDescription>
        </Field>
      )}

      <Field>
        <FieldLabel htmlFor={`${id}-merchant`}>Renommer le marchand</FieldLabel>
        <Input
          id={`${id}-merchant`}
          autoComplete="off"
          maxLength={MERCHANT_MAX}
          value={form.merchant}
          onChange={(event) => change({ merchant: event.target.value })}
        />
      </Field>

      <Field orientation="horizontal" className="min-h-11 items-center">
        <Switch
          id={`${id}-enabled`}
          checked={form.enabled}
          onCheckedChange={(enabled) => change({ enabled })}
        />
        <FieldLabel htmlFor={`${id}-enabled`}>Règle active</FieldLabel>
      </Field>

      <Field>
        <FieldLabel id={`${id}-priority`}>Priorité</FieldLabel>
        <div
          role="group"
          aria-labelledby={`${id}-priority`}
          className="flex items-center gap-2"
        >
          <Button
            type="button"
            variant="secondary"
            outline
            iconOnly
            aria-label="Baisser la priorité"
            disabled={form.priority <= PRIORITY_MIN}
            onClick={() => change({ priority: form.priority - 1 })}
          >
            <MinusIcon />
          </Button>
          <output
            aria-live="polite"
            className="min-w-[4rem] flex-1 text-center text-sm tabular-nums"
          >
            {form.priority === 0
              ? 'Normale'
              : form.priority > 0
                ? `+${form.priority}`
                : form.priority}
          </output>
          <Button
            type="button"
            variant="secondary"
            outline
            iconOnly
            aria-label="Monter la priorité"
            disabled={form.priority >= PRIORITY_MAX}
            onClick={() => change({ priority: form.priority + 1 })}
          >
            <PlusIcon />
          </Button>
        </div>
        <FieldDescription>
          Par défaut, la règle la plus précise passe en premier. Une priorité
          plus haute passe avant, même devant une règle plus précise.
        </FieldDescription>
      </Field>
    </Advanced>
  )
}
