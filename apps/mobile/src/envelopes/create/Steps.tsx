import DateTimePicker from '@react-native-community/datetimepicker'
import {
  Calendar,
  CalendarClock,
  CalendarOff,
  Infinity as InfinityIcon,
  Target,
} from 'lucide-react-native'
import { Platform, TextInput, View } from 'react-native'
import { centsToInput } from '@capi/shared/amounts'
import { NAME_MAX, WHEN_CHOICES } from '@capi/shared/envelope-steps'
import type { Step, When } from '@capi/shared/envelope-steps'
import { addMonthsTo, ENVELOPE_TEMPLATES } from '@capi/shared/envelopes'
import {
  formatCalendarDate,
  formatCents,
  formatWholeEuros,
} from '@capi/shared/money'
import { fromLocalDate, toLocalDate } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { IconGrid } from '../EditorPages'
import { Accounts, AmountCard } from '../MoveParts'
import type { NewEnvelope } from './use-new-envelope'

const BADGE = 64

/** « Pour quoi ? »: a template gives the icon, the colour and the categories. */
export function WhatStep({
  envelope,
  onPicked,
}: {
  envelope: NewEnvelope
  /** A tile was tapped: on to its name. */
  onPicked: () => void
}) {
  const theme = useTheme()
  const chosen = envelope.draft.template?.key
  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}
    >
      {ENVELOPE_TEMPLATES.map((template) => (
        <Press
          key={template.key}
          sink={0.96}
          accessibilityRole="radio"
          accessibilityLabel={template.label}
          accessibilityState={{ checked: template.key === chosen }}
          onPress={() => {
            haptic.choice()
            envelope.change({
              template,
              name: template.name,
              icon: template.icon,
            })
            onPicked()
          }}
          style={{
            flexGrow: 1,
            flexBasis: '45%',
            minHeight: 108,
            gap: 8,
            padding: 12,
            borderRadius: 26,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.card,
            borderWidth: 2.5,
            borderColor:
              template.key === chosen ? template.color : 'transparent',
          }}
        >
          <Disc
            icon={categoryIcon(template.icon)}
            color={template.color}
            size={46}
            solid
          />
          <T size={17} weight={600} numberOfLines={1}>
            {template.label}
          </T>
        </Press>
      ))}
    </View>
  )
}

/** « Son nom »: the badge, the name typed beside it, every icon under. */
export function NameStep({ envelope }: { envelope: NewEnvelope }) {
  const theme = useTheme()
  const { draft, color } = envelope
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Disc
          icon={categoryIcon(draft.icon)}
          color={color}
          size={BADGE}
          solid
        />
        <TextInput
          accessibilityLabel="Nom"
          placeholder="Lisbonne en mai"
          placeholderTextColor={theme.muted}
          value={draft.name}
          maxLength={NAME_MAX}
          maxFontSizeMultiplier={LARGEST_TEXT}
          returnKeyType="done"
          onChangeText={(name) => envelope.change({ name })}
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 56,
            fontSize: 24,
            fontFamily: face(600),
            color: theme.foreground,
          }}
        />
      </View>
      <IconGrid
        value={draft.icon}
        color={color}
        onPick={(icon) => envelope.change({ icon })}
      />
    </>
  )
}

/** « Un objectif ? »: an amount to reach, or none. */
export function TargetStep({ envelope }: { envelope: NewEnvelope }) {
  const theme = useTheme()
  const { draft } = envelope
  return (
    <>
      <Card style={{ padding: 6 }}>
        <ChoiceRows
          value={draft.noTarget ? 'none' : 'target'}
          onChange={(choice) =>
            envelope.change(
              choice === 'none'
                ? { noTarget: true, when: null }
                : { noTarget: false },
            )
          }
          options={[
            {
              value: 'target',
              label: 'Un objectif',
              note: 'Un voyage, un achat',
              icon: Target,
              color: theme.primary,
            },
            {
              value: 'none',
              label: 'Sans objectif',
              note: 'Imprévus, cadeaux',
              icon: InfinityIcon,
              color: theme.primary,
            },
          ]}
        />
      </Card>
      {!draft.noTarget && (
        <AmountCard
          label="Montant visé"
          value={draft.target}
          onChange={(target) => envelope.change({ target })}
        />
      )}
    </>
  )
}

const WHEN_ICONS = {
  '3': CalendarClock,
  '6': CalendarClock,
  '12': CalendarClock,
  date: Calendar,
  none: CalendarOff,
} as const

/** What a choice of « Pour quand ? » means each month, when it has a day. */
function monthlyNote(envelope: NewEnvelope, key: When, months?: number) {
  const due =
    months !== undefined
      ? addMonthsTo(envelope.today, months)
      : key === 'date' && envelope.draft.when === 'date'
        ? envelope.dueDate
        : null
  const monthly = due ? envelope.monthlyFor(due) : null
  return monthly === null ? undefined : `${formatWholeEuros(monthly)} / mois`
}

/** « Pour quand ? »: in so many months, a day, or no date. */
export function WhenStep({ envelope }: { envelope: NewEnvelope }) {
  const theme = useTheme()
  const { draft, today } = envelope
  return (
    <>
      <Card style={{ padding: 6 }}>
        <ChoiceRows
          value={draft.when}
          onChange={(when) =>
            envelope.change({
              when,
              // A day to start from: the calendar opens a month ahead.
              ...(when === 'date' && draft.date === ''
                ? { date: addMonthsTo(today, 1) }
                : {}),
            })
          }
          options={WHEN_CHOICES.map(({ key, label, months }) => ({
            value: key,
            label,
            note: monthlyNote(envelope, key, months),
            icon: WHEN_ICONS[key],
            color: theme.primary,
          }))}
        />
      </Card>
      {draft.when === 'date' && (
        <Card style={{ padding: 8 }}>
          {Platform.OS === 'web' ? (
            <T size={20} weight={600} style={{ padding: 10 }}>
              {formatCalendarDate(draft.date)}
            </T>
          ) : (
            <DateTimePicker
              mode="date"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              locale="fr-FR"
              accentColor={theme.primary}
              themeVariant={theme.dark ? 'dark' : 'light'}
              minimumDate={toLocalDate(today)}
              value={toLocalDate(draft.date)}
              onChange={(event, date) => {
                if (event.type === 'set' && date)
                  envelope.change({ date: fromLocalDate(date) })
              }}
            />
          )}
        </Card>
      )}
    </>
  )
}

/** « Déjà de côté ? »: one amount from an account's « libre », or nothing. */
export function StartStep({
  envelope,
  refused,
}: {
  envelope: NewEnvelope
  refused: boolean
}) {
  const theme = useTheme()
  const { draft, source, sources } = envelope
  const free = source?.cents ?? 0
  return (
    <>
      <T size={16.5} color={theme.muted} style={{ marginTop: -8 }}>
        Pris sur le « libre ». Vide : rien pour l’instant.
      </T>
      <AmountCard
        label="Déjà de côté"
        value={draft.start}
        refused={refused}
        onChange={(start) => envelope.change({ start })}
      />
      <Button
        kind="quiet"
        label="Tout"
        disabled={free <= 0}
        onPress={() => {
          haptic.key()
          envelope.change({ start: centsToInput(free) })
        }}
      />
      {sources.length > 0 && (
        <Accounts
          sources={sources}
          word="libres"
          value={source?.accountId ?? null}
          onChange={(startAccount) =>
            envelope.change({ startAccount, start: '' })
          }
        />
      )}
    </>
  )
}

/** One answer of the recap; a tap goes back to its step. */
function RecapRow({
  label,
  value,
  note,
  onEdit,
}: {
  label: string
  value: string
  note?: string
  onEdit: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`${label}, ${value}${note ? `, ${note}` : ''}, modifier`}
      onPress={() => {
        haptic.key()
        onEdit()
      }}
      style={{
        minHeight: 56,
        gap: 12,
        paddingHorizontal: 10,
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <T size={16.5} color={theme.muted} style={{ width: 112 }}>
        {label}
      </T>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={18} weight={600} numberOfLines={2}>
          {value}
        </T>
        {note && (
          <T size={15.5} color={theme.muted} numberOfLines={1}>
            {note}
          </T>
        )}
      </View>
    </Press>
  )
}

/** « C’est bon ? »: every answer, each line back to its step. */
export function ReviewStep({
  envelope,
  onEdit,
}: {
  envelope: NewEnvelope
  onEdit: (step: Step) => void
}) {
  const { draft, targetCents, dueDate, source, startCents, paysFor } = envelope
  const monthly = dueDate ? envelope.monthlyFor(dueDate) : null
  return (
    <Card style={{ padding: 6 }}>
      <RecapRow
        label="Nom"
        value={draft.name.trim()}
        onEdit={() => onEdit('name')}
      />
      <RecapRow
        label="Montant"
        value={
          targetCents === null ? 'Sans objectif' : formatCents(targetCents)
        }
        onEdit={() => onEdit('amount')}
      />
      {!draft.noTarget && (
        <RecapRow
          label="Pour quand"
          value={dueDate ? formatCalendarDate(dueDate) : 'Pas de date'}
          note={
            monthly === null
              ? undefined
              : `${formatWholeEuros(monthly)} par mois`
          }
          onEdit={() => onEdit('when')}
        />
      )}
      <RecapRow
        label="Déjà de côté"
        value={startCents > 0 ? formatCents(startCents) : 'Rien'}
        note={startCents > 0 ? source?.name : undefined}
        onEdit={() => onEdit('start')}
      />
      {paysFor.length > 0 && (
        <RecapRow
          label="Paie pour"
          value={paysFor.map((category) => category.name).join(', ')}
          onEdit={() => onEdit('what')}
        />
      )}
    </Card>
  )
}
