import {
  Button,
  FieldError,
  IconDisc,
  Input,
  SETTING_GROUP_CLASS,
} from '@capi/ui'
import { HashIcon, ScanBarcodeIcon, TagIcon, TypeIcon } from 'lucide-react'
import { useId } from 'react'
import { normalizeIsin, shortName, tickerOf } from '@capi/shared/positions'
import type { LineFormErrors, LineFormValues } from '@capi/shared/positions'
import type { SecurityDto } from '#/api/types.gen'
import {
  FieldLine,
  FORM_SHEET_KEY,
  FormSheetFooter,
  SheetScroll,
} from '#/components/sheets'

/** A text field that reads as its row's value: no box, on the right. */
const BARE_TEXT =
  'h-[44px] w-full rounded-lg border-0 bg-transparent bg-none px-1 text-right text-[16px] shadow-none not-focus:bg-transparent! not-focus:shadow-none! md:text-[16px]'

/** The securities named before that match what is typed, the held ones out. */
export function matchingSecurities(
  securities: readonly SecurityDto[],
  typed: string,
  held: readonly string[],
): SecurityDto[] {
  const words = typed.trim().toLowerCase()
  const isin = normalizeIsin(typed)
  return securities
    .filter(
      (security) =>
        !held.includes(security.isin) &&
        (words === '' ||
          security.isin.startsWith(isin) ||
          security.name.toLowerCase().includes(words)),
    )
    .slice(0, 5)
}

/**
 * Which security (#1280), alone on its page like a crypto line: its ISIN, or
 * one named before, a key each.
 */
export function IsinPage({
  isin,
  error,
  securities,
  onChange,
  onPick,
  onNext,
}: {
  isin: string
  error?: string
  securities: readonly SecurityDto[]
  onChange: (isin: string) => void
  onPick: (isin: string) => void
  onNext: () => void
}) {
  const id = useId()
  return (
    <form
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault()
        onNext()
      }}
    >
      <SheetScroll className="space-y-2 px-4 pt-1 pb-3">
        <div className={SETTING_GROUP_CLASS}>
          <FieldLine
            icon={ScanBarcodeIcon}
            color="var(--chart-1)"
            label="ISIN"
            htmlFor={id}
          >
            <Input
              id={id}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={16}
              placeholder="FR0000000000"
              className={`${BARE_TEXT} font-mono`}
              value={isin}
              aria-invalid={error !== undefined}
              onChange={(event) => onChange(event.target.value)}
            />
          </FieldLine>
        </div>
        {error && <FieldError className="px-3">{error}</FieldError>}
        {securities.length > 0 && (
          <div className="grid gap-[6px]" aria-label="Titres déjà connus">
            {securities.map((security) => (
              <button
                key={security.isin}
                type="button"
                onClick={() => onPick(security.isin)}
                className="card-surface rounded-card focus-visible:ring-ring/50 flex min-h-[52px] items-center gap-3 px-3 text-left transition-transform outline-none focus-visible:ring-[3px] active:scale-[0.98]"
              >
                <LineDisc line={security} />
                <span className="min-w-0">
                  <span className="block truncate text-[16px] leading-tight font-medium">
                    {shortName(security.name)}
                  </span>
                  <span className="text-muted-foreground block font-mono text-xs">
                    {security.isin}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </SheetScroll>
      <FormSheetFooter>
        <Button type="submit" className={FORM_SHEET_KEY}>
          Suivant
        </Button>
      </FormSheetFooter>
    </form>
  )
}

function LineDisc({ line }: { line: { name: string; ticker: string | null } }) {
  return (
    <IconDisc
      color="var(--chart-1)"
      size="lg"
      className="text-[0.5rem] font-bold tracking-tighter"
    >
      {tickerOf(line)}
    </IconDisc>
  )
}

/** The security the figures are about: its ticker, its name, its ISIN. */
export function LineRecap({
  line,
}: {
  line: { name: string; ticker: string | null; isin: string }
}) {
  return (
    <div className="flex items-center gap-3 px-1">
      <LineDisc line={line} />
      <p className="min-w-0">
        <span className="block truncate text-[17px] leading-tight font-semibold">
          {shortName(line.name)}
        </span>
        <span className="text-muted-foreground block font-mono text-xs">
          {line.isin}
        </span>
      </p>
    </div>
  )
}

/**
 * A line's figures as rows of one card: its name when the security is new,
 * how many parts, what one cost.
 */
export function LineRows({
  values,
  shown,
  named,
  set,
}: {
  values: LineFormValues
  shown: LineFormErrors
  /** The security is known already: no name to type. */
  named: boolean
  set: (change: Partial<LineFormValues>) => void
}) {
  const id = useId()
  return (
    <div className={SETTING_GROUP_CLASS}>
      {!named && (
        <FieldLine
          icon={TypeIcon}
          color="var(--chart-6)"
          label="Nom"
          htmlFor={`${id}-name`}
          error={shown.name}
        >
          <Input
            id={`${id}-name`}
            maxLength={200}
            placeholder="ETF Monde"
            className={BARE_TEXT}
            value={values.name}
            aria-invalid={shown.name !== undefined}
            onChange={(event) => set({ name: event.target.value })}
          />
        </FieldLine>
      )}
      <FieldLine
        icon={HashIcon}
        color="var(--chart-1)"
        label="Quantité"
        htmlFor={`${id}-quantity`}
        error={shown.quantity}
      >
        <Input
          id={`${id}-quantity`}
          inputMode="decimal"
          autoComplete="off"
          placeholder="12"
          className={`${BARE_TEXT} tabular-nums`}
          value={values.quantity}
          aria-invalid={shown.quantity !== undefined}
          onChange={(event) => set({ quantity: event.target.value })}
        />
      </FieldLine>
      <FieldLine
        icon={TagIcon}
        color="var(--chart-7)"
        label="PRU"
        htmlFor={`${id}-cost`}
        error={shown.unitCost}
      >
        <Input
          id={`${id}-cost`}
          inputMode="decimal"
          autoComplete="off"
          placeholder="Facultatif"
          aria-description="Prix de revient unitaire en euros, facultatif : il donne le résultat de la ligne."
          className={`${BARE_TEXT} tabular-nums`}
          value={values.unitCost}
          aria-invalid={shown.unitCost !== undefined}
          onChange={(event) => set({ unitCost: event.target.value })}
        />
      </FieldLine>
    </div>
  )
}
