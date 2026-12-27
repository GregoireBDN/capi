import {
  DATE_FORMAT_LABEL,
  DECIMAL_LABEL,
  ENCODING_LABEL,
  FORMAT_FIELD_LABEL,
  OPTIONAL_FIELDS,
  amountFields,
  sampleOf,
} from '@capi/shared/import-format'
import type {
  AmountMode,
  CsvDateFormat,
  CsvEncoding,
  DecimalSeparator,
  FormatDraft,
  FormatField,
} from '@capi/shared/import-format'
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Euro,
  Languages,
  Scale,
  Tag,
  Text,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import type { CsvInspectionDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { PillChoice } from '#/ui/PillChoice'
import { SectionTitle } from '#/ui/SectionTitle'
import { TextRow, ValueRow } from '#/ui/SettingRow'

/** What a page of the format's panel chooses. */
export type FormatSetting = FormatField | 'dateFormat' | 'decimal' | 'encoding'

const NAME_MAX = 100
/** No column: a field the format goes without. */
const NONE = ''

const FIELD_LOOK: Record<
  FormatField,
  { icon: LucideIcon; tone: (theme: Theme) => string }
> = {
  date: { icon: CalendarDays, tone: (t) => t.chart1 },
  label: { icon: Text, tone: (t) => t.chart7 },
  amount: { icon: Euro, tone: (t) => t.primary },
  debit: { icon: ArrowUpRight, tone: (t) => t.expense },
  credit: { icon: ArrowDownLeft, tone: (t) => t.income },
  balance: { icon: Scale, tone: (t) => t.good },
  valueDate: { icon: CalendarClock, tone: (t) => t.muted },
}

const SETTING_TITLE: Record<FormatSetting, string> = {
  ...FORMAT_FIELD_LABEL,
  dateFormat: 'Dates',
  decimal: 'Décimales',
  encoding: 'Encodage',
}

const AMOUNT_MODES: { value: AmountMode; label: string }[] = [
  { value: 'amount', label: 'Une colonne' },
  { value: 'debitCredit', label: 'Débit et crédit' },
]

interface FormProps {
  draft: FormatDraft
  onChange: (patch: Partial<FormatDraft>) => void
}

/**
 * The format's cards: its name, which column is which (each line opens the
 * file's columns), then how the file writes its dates and amounts.
 */
export function FormatCards({
  draft,
  onChange,
  onOpen,
}: FormProps & { onOpen: (setting: FormatSetting) => void }) {
  const theme = useTheme()
  const { mapping, mode } = draft
  const column = (field: FormatField) => {
    const look = FIELD_LOOK[field]
    return (
      <ValueRow
        key={field}
        icon={look.icon}
        color={look.tone(theme)}
        label={FORMAT_FIELD_LABEL[field]}
        value={
          mapping[field] ||
          (OPTIONAL_FIELDS.includes(field) ? 'Aucune' : 'À choisir')
        }
        onPress={() => onOpen(field)}
      />
    )
  }
  return (
    <>
      <Card style={{ paddingHorizontal: 14 }}>
        <TextRow
          icon={Tag}
          color={theme.primary}
          label="Nom du format"
          value={draft.name}
          maxLength={NAME_MAX}
          onChange={(name) => onChange({ name })}
        />
      </Card>
      <View style={{ gap: 11 }}>
        <SectionTitle>Colonnes</SectionTitle>
        <Card style={{ paddingHorizontal: 14, paddingVertical: 4 }}>
          {column('date')}
          {column('label')}
          <View style={{ paddingVertical: 4 }}>
            <PillChoice
              centred
              label="Montant"
              options={AMOUNT_MODES}
              value={mode}
              onChange={(next) => onChange({ mode: next })}
            />
          </View>
          {amountFields(mode).map(column)}
          {OPTIONAL_FIELDS.map(column)}
        </Card>
      </View>
      <View style={{ gap: 11 }}>
        <SectionTitle>Écriture</SectionTitle>
        <Card style={{ paddingHorizontal: 14, paddingVertical: 4 }}>
          <ValueRow
            icon={CalendarRange}
            color={theme.chart1}
            label="Dates"
            value={DATE_FORMAT_LABEL[draft.dateFormat]}
            onPress={() => onOpen('dateFormat')}
          />
          <ValueRow
            icon={Euro}
            color={theme.primary}
            label="Décimales"
            value={DECIMAL_LABEL[draft.decimal]}
            onPress={() => onOpen('decimal')}
          />
          <ValueRow
            icon={Languages}
            color={theme.muted}
            label="Encodage"
            value={ENCODING_LABEL[draft.encoding]}
            onPress={() => onOpen('encoding')}
          />
        </Card>
      </View>
    </>
  )
}

const options = <TValue extends string>(labels: Record<TValue, string>) =>
  (Object.keys(labels) as TValue[]).map((value) => ({
    value,
    label: labels[value],
  }))

/**
 * A page of the format's panel: the file's columns for a field, each with
 * what its first line holds, or the ways a date or an amount is written.
 * A choice goes back by itself.
 */
export function FormatSettingPage({
  setting,
  draft,
  inspection,
  onChange,
  onBack,
}: FormProps & {
  setting: FormatSetting
  inspection: CsvInspectionDto
  onBack: () => void
}) {
  const pick = (patch: Partial<FormatDraft>) => {
    onChange(patch)
    onBack()
  }
  return (
    <DetailPage
      title={SETTING_TITLE[setting]}
      back="Retour au format"
      onBack={onBack}
    >
      <Card style={{ padding: 7 }}>
        {setting === 'dateFormat' ? (
          <ChoiceRows<CsvDateFormat>
            options={options(DATE_FORMAT_LABEL)}
            value={draft.dateFormat}
            onChange={(dateFormat) => pick({ dateFormat })}
          />
        ) : setting === 'decimal' ? (
          <ChoiceRows<DecimalSeparator>
            options={options(DECIMAL_LABEL)}
            value={draft.decimal}
            onChange={(decimal) => pick({ decimal })}
          />
        ) : setting === 'encoding' ? (
          <ChoiceRows<CsvEncoding>
            options={options(ENCODING_LABEL)}
            value={draft.encoding}
            onChange={(encoding) => pick({ encoding })}
          />
        ) : (
          <ChoiceRows
            options={[
              ...(OPTIONAL_FIELDS.includes(setting)
                ? [{ value: NONE, label: 'Aucune' }]
                : []),
              ...inspection.headers
                .filter((header) => header !== '')
                .map((header) => ({
                  value: header,
                  label: header,
                  note: sampleOf(inspection, header) || undefined,
                })),
            ]}
            value={draft.mapping[setting] || null}
            onChange={(header) =>
              pick({ mapping: { ...draft.mapping, [setting]: header } })
            }
          />
        )}
      </Card>
    </DetailPage>
  )
}
