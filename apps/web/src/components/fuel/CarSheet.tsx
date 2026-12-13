import {
  Button,
  ChoiceTiles,
  Field,
  FieldLabel,
  Input,
  Sheet,
  SheetBar,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { UserIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { CarDto, FuelDriver, FuelShareDto } from '#/api/types.gen'
import {
  addCar,
  afterFuelChanged,
  ContactAvatar,
  owedErrorMessage,
  removeCar,
  updateCar,
} from '#/components/owed'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'

/** « 9,5 » (cts/km) → 95 tenths of a cent; null when empty or wrong. */
export function parseCostPerKm(text: string): number | null {
  const trimmed = text.trim().replace(',', '.')
  if (!/^\d{1,4}(\.\d)?$/.test(trimmed)) return null
  const [whole, tenth = '0'] = trimmed.split('.')
  const value = Number(whole) * 10 + Number(tenth)
  return value > 0 && value <= 10_000 ? value : null
}

/** « 3 » (cts/km of wear) → 30 tenths of a cent; 0 allowed (#1125). */
export function parseWearPerKm(text: string): number | null {
  const trimmed = text.trim()
  if (trimmed === '0') return 0
  return parseCostPerKm(trimmed)
}

function costText(costPerKm: number | null): string {
  if (costPerKm === null) return ''
  return (costPerKm / 10).toLocaleString('fr-FR', { maximumFractionDigits: 1 })
}

/**
 * A car of the fuel share (#963): its name, who usually drives it, what a
 * km costs (for a trip in the other's car). New when `car` is `'new'`.
 */
export function CarSheet({
  share,
  car,
  onOpenChange,
}: {
  share: FuelShareDto
  car: CarDto | 'new' | null
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={car !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        {car && (
          <CarForm
            key={car === 'new' ? 'new' : car.id}
            share={share}
            car={car === 'new' ? null : car}
            onDone={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

/** A per-km figure typed in cts/km: empty is none. */
function usePerKmField(
  initial: number | null,
  parse: (text: string) => number | null,
) {
  const [text, setText] = useState(costText(initial))
  const value = text.trim() === '' ? null : parse(text)
  return { text, setText, value, valid: text.trim() === '' || value !== null }
}

function CarForm({
  share,
  car,
  onDone,
}: {
  share: FuelShareDto
  car: CarDto | null
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(car?.name ?? '')
  const [driver, setDriver] = useState<FuelDriver>(car?.driver ?? 'me')
  const cost = usePerKmField(car?.costPerKm ?? null, parseCostPerKm)
  const wear = usePerKmField(car?.wearPerKm ?? null, parseWearPerKm)
  const valid = name.trim() !== '' && cost.valid && wear.valid
  const done = async () => {
    await afterFuelChanged(queryClient)
    onDone()
  }
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: name.trim(),
        driver,
        costPerKm: cost.value,
        wearPerKm: wear.value,
      }
      return car ? updateCar(car.id, body) : addCar(share.id, body)
    },
    onSuccess: done,
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const remove = useMutation({
    mutationFn: () => removeCar(car!.id),
    onSuccess: done,
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <>
      <SheetBar title={car ? car.name : 'Nouvelle voiture'} />
      <FormSheetBody>
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault()
            if (valid) save.mutate()
          }}
        >
          <Field>
            <FieldLabel htmlFor="car-name">Nom</FieldLabel>
            <Input
              id="car-name"
              value={name}
              maxLength={60}
              autoFocus={car === null}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <ChoiceTiles
            aria-label="Conducteur"
            options={[
              {
                value: 'me',
                label: 'Moi',
                icon: <UserIcon />,
                color: '#2563eb',
              },
              {
                value: 'contact',
                label: share.contactName,
                icon: <ContactAvatar name={share.contactName} size="sm" />,
                color: '#d97706',
              },
            ]}
            value={driver}
            onValueChange={(value) => setDriver(value)}
          />
          <div className="flex gap-3">
            <Field className="min-w-0 flex-1">
              <FieldLabel htmlFor="car-cost">cts/km</FieldLabel>
              <Input
                id="car-cost"
                inputMode="decimal"
                placeholder="9"
                value={cost.text}
                onChange={(event) => cost.setText(event.target.value)}
              />
            </Field>
            {share.mode === 'per_km' && (
              <Field className="min-w-0 flex-1">
                <FieldLabel htmlFor="car-wear">Usure cts/km</FieldLabel>
                <Input
                  id="car-wear"
                  inputMode="decimal"
                  placeholder="0"
                  value={wear.text}
                  aria-invalid={!wear.valid}
                  onChange={(event) => wear.setText(event.target.value)}
                />
              </Field>
            )}
          </div>
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={!valid || save.isPending}
          >
            Enregistrer
          </Button>
          {car && (
            <Button
              type="button"
              variant="danger"
              ghost
              className="w-full"
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              Supprimer
            </Button>
          )}
        </form>
      </FormSheetBody>
    </>
  )
}
