import type { HandTitleErrors, TitleDraft } from '@capi/shared/titles'
import { ScanBarcode, Type } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { HoldingField } from '#/steps/HoldingAmount'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'

const NAME_MAX = 200
const ISIN_MAX = 16

/**
 * After how many of a title there are (#1955): the price of one, filled in
 * when Capi knows it, and what was paid for one where it is asked.
 */
export function TitleRows({
  draft,
  onChange,
  withPaid = false,
}: {
  draft: TitleDraft
  onChange: (draft: TitleDraft) => void
  /** Asks what one was paid too, which gives the result. */
  withPaid?: boolean
}) {
  return (
    <>
      <HoldingField
        label="Prix d’un titre"
        unit="€"
        value={draft.price}
        onChange={(price) => onChange({ ...draft, price })}
      />
      {withPaid && (
        <HoldingField
          label="Payé par titre"
          unit="€"
          value={draft.paid}
          onChange={(paid) => onChange({ ...draft, paid })}
        />
      )}
    </>
  )
}

/**
 * A share or a fund no list knows, typed by hand: its name and the code its
 * bank or broker shows beside it.
 */
export function HandTitleFields({
  typed,
  onChange,
  errors,
}: {
  typed: { name: string; isin: string }
  onChange: (typed: { name: string; isin: string }) => void
  /** What is missing, once « Continuer » was touched. */
  errors: HandTitleErrors
}) {
  return (
    <Card style={{ padding: 16, gap: 16 }}>
      <Labelled label="Son nom">
        <TextField
          icon={Type}
          label="ex. Amundi PEA Monde"
          accessibilityLabel="Son nom"
          value={typed.name}
          onChange={(name) => onChange({ ...typed, name })}
          maxLength={NAME_MAX}
          autoFocus
          error={errors.name}
        />
      </Labelled>
      <Labelled label="Son code (ISIN)">
        <TextField
          icon={ScanBarcode}
          label="FR0000000000"
          accessibilityLabel="Son code (ISIN)"
          value={typed.isin}
          onChange={(isin) => onChange({ ...typed, isin })}
          maxLength={ISIN_MAX}
          autoCapitalize="characters"
          error={errors.isin}
          hint="12 caractères, à côté du nom chez ton courtier"
        />
      </Labelled>
    </Card>
  )
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <T weight={600}>{label}</T>
      {children}
    </View>
  )
}
