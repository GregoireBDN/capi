import { RotateCcw, X } from 'lucide-react-native'
import { View } from 'react-native'
import { centsToInput } from '@capi/shared/amounts'
import { pickableCategories } from '@capi/shared/categories'
import { formatCents } from '@capi/shared/money'
import { RECURRING_SECTIONS, SECTION_LABELS } from '@capi/shared/recurring'
import type { RecurringSection } from '@capi/shared/recurring'
import {
  CREDIT_PERIODS,
  draftPeriod,
  paymentCents,
  periodOfCadence,
  periodPatch,
} from '@capi/shared/recurring-draft'
import type { RecurringDraft } from '@capi/shared/recurring-draft'
import {
  PAY_PERIODS,
  periodKey,
  periodLabel,
  periodMonthlyCents,
  periodOfKey,
  periodsWith,
} from '@capi/shared/subscription-follow'
import { SECTION_TONES } from '@capi/shared/tones'
import { typedText } from '#/lib/typed-text'
import type { CategoryDto, RecurringItemDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { TextInput } from '#/ui/covered'
import { face, T, TIGHT_TEXT } from '#/ui/T'

interface PageProps {
  item: RecurringItemDto
  draft: RecurringDraft
  onChange: (patch: Partial<RecurringDraft>) => void
  onBack: () => void
}

const back = (item: RecurringItemDto) => `Retour à ${item.name}`

/** The owner's amount (#767); empty follows the detected one, its hint. */
export function AmountPage({
  item,
  draft,
  error,
  onChange,
  onBack,
}: PageProps & { error: string | null }) {
  const theme = useTheme()
  // The owner's amount reads as fixed: the charges say if it varies.
  const varies =
    item.amountOverrideCents === null
      ? item.amountType === 'variable'
      : item.minAmountCents !== item.maxAmountCents
  return (
    <DetailPage title="Montant" back={back(item)} onBack={onBack}>
      <View
        style={{
          alignSelf: 'center',
          width: 230,
          height: 72,
          borderRadius: 24,
          paddingHorizontal: 18,
          gap: 6,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.card,
          boxShadow: error ? `0 0 0 2px ${theme.destructive}` : theme.shadow,
        }}
      >
        <TextInput
          accessibilityLabel="Montant"
          value={draft.amount}
          placeholder={centsToInput(item.detectedAmountCents)}
          placeholderTextColor={theme.muted}
          keyboardType="decimal-pad"
          maxFontSizeMultiplier={TIGHT_TEXT}
          selectTextOnFocus
          onChangeText={(text) => {
            const amount = text === '' ? '' : typedText(text)
            if (amount !== null) onChange({ amount })
          }}
          style={{
            flex: 1,
            // A browser gives a field a width of its own.
            minWidth: 0,
            height: 72,
            textAlign: 'center',
            fontSize: 34,
            fontFamily: face(600),
            fontVariant: ['tabular-nums'],
            color: theme.foreground,
          }}
        />
        <T size={26} color={theme.muted}>
          €
        </T>
      </View>
      {error && (
        <T size={16} color={theme.destructive} style={{ textAlign: 'center' }}>
          {error}
        </T>
      )}
      <T size={17} color={theme.muted} tabular style={{ textAlign: 'center' }}>
        {`Détecté : ${varies ? '~ ' : ''}${formatCents(item.detectedAmountCents)}`}
      </T>
      {draft.amount !== '' && (
        <Button
          kind="quiet"
          icon={RotateCcw}
          label="Revenir au montant détecté"
          onPress={() => {
            haptic.key()
            onChange({ amount: '' })
          }}
        />
      )}
    </DetailPage>
  )
}

/**
 * « Rythme » (#1253): one question, how often it is paid (the owner's
 * « Une liste », 2026-12-30), each answer with what it comes to a month.
 */
export function RhythmPage({ item, draft, onChange, onBack }: PageProps) {
  const chosen = draftPeriod(draft)
  const detected = periodOfCadence(item.detectedCadence)
  const paid = paymentCents(item)
  return (
    <DetailPage title="Rythme" back={back(item)} onBack={onBack}>
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={periodKey(chosen)}
          onChange={(key) => onChange(periodPatch(item, periodOfKey(key)))}
          options={periodsWith(
            chosen,
            item.direction === 'debit' ? PAY_PERIODS : CREDIT_PERIODS,
          ).map((period) => ({
            value: periodKey(period),
            label: periodLabel(period),
            note: period === detected ? 'Détecté' : undefined,
            side: `${formatCents(periodMonthlyCents(paid, period))} / mois`,
          }))}
        />
      </Card>
    </DetailPage>
  )
}

/** « Rangé dans » (#767): where a debit is shown; a tap chooses. */
export function SectionPage({ item, draft, onChange, onBack }: PageProps) {
  const theme = useTheme()
  return (
    <DetailPage title="Rangé dans" back={back(item)} onBack={onBack}>
      <Card style={{ padding: 7 }}>
        <ChoiceRows<RecurringSection>
          value={draft.section}
          onChange={(section) => {
            onChange({ section })
            onBack()
          }}
          options={RECURRING_SECTIONS.map((section) => ({
            value: section,
            label: SECTION_LABELS[section],
            color: theme[SECTION_TONES[section]],
          }))}
        />
      </Card>
    </DetailPage>
  )
}

const NONE = 'none'

/**
 * « Catégorie »: the categories of the item's side. « Abonnements » also
 * files a debit in that section, as on the web.
 */
export function CategoryPage({
  item,
  draft,
  categories,
  onChange,
  onBack,
}: PageProps & { categories: readonly CategoryDto[] }) {
  const theme = useTheme()
  const debit = item.direction === 'debit'
  const offered = pickableCategories(categories, draft.categoryId).filter(
    ({ kind }) => kind === (debit ? 'expense' : 'income'),
  )
  return (
    <DetailPage title="Catégorie" back={back(item)} onBack={onBack}>
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={draft.categoryId || NONE}
          onChange={(id) => {
            const picked = offered.find((category) => category.id === id)
            onChange({
              categoryId: picked?.id ?? '',
              ...(debit &&
                picked?.slug === 'subscriptions' && {
                  section: 'subscription',
                }),
            })
            onBack()
          }}
          options={[
            ...offered.map(({ id, name, icon, color }) => ({
              value: id,
              label: name,
              icon: categoryIcon(icon),
              color: color ?? theme.muted,
            })),
            {
              value: NONE,
              label: 'Sans catégorie',
              icon: X,
              color: theme.muted,
            },
          ]}
        />
      </Card>
    </DetailPage>
  )
}
