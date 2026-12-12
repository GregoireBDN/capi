import { Label, Switch } from '@capi/ui'

/** Under the switch, by the item's direction (#661; incomes too, #967). */
const HINT = {
  debit: 'Le jour du prélèvement, remplacée au relevé.',
  credit: 'Le jour du versement, remplacée au relevé.',
} as const

/**
 * « Créer l’opération à l’avance » in the recurring editor: Capi creates
 * each charge (or income, #967) on its day, replaced by its bank row.
 */
export function ExpectedSwitch({
  id,
  direction,
  checked,
  onCheckedChange,
}: {
  id: string
  direction: 'debit' | 'credit'
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-start gap-3">
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
      <div className="space-y-0.5">
        <Label htmlFor={id} className="font-normal">
          Créer l’opération à l’avance
        </Label>
        <p className="text-muted-foreground text-xs">{HINT[direction]}</p>
      </div>
    </div>
  )
}
