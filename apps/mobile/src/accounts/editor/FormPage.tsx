import {
  institutionPlaceholder,
  isGiftCardType,
  NAME_MAX,
  startLabel,
  startsWithValue,
  takesFollow,
} from '@capi/shared/account-form'
import type {
  AccountFormErrors,
  AccountFormValues,
} from '@capi/shared/account-form'
import { ACCOUNT_TYPE_LABELS } from '@capi/shared/accounts'
import { LARGE_AMOUNT_CENTS } from '@capi/shared/amounts'
import type { AmountSign } from '@capi/shared/amounts'
import {
  Archive,
  ArchiveRestore,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  FileUp,
  PiggyBank,
  Trash2,
} from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, TextInput, View } from 'react-native'
import { AmountField } from '#/add/AmountField'
import { typedText } from '#/add/draft'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { mix, useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { RoundKey } from '#/ui/RoundKey'
import { SettingRow, SwitchRow } from '#/ui/SettingRow'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { SignKey } from '../ValueForm'
import { DayRow } from './DayRow'

/** White text keeps 4.5:1 on every type's colour, darkened this much. */
const DEEP = 0.62
const WHITE = '#ffffff'
const FAINT = 'rgba(255,255,255,0.72)'

/** The typed amount with its sign: « -120,50 » for an overdraft. */
const signedText = (typed: string, sign: AmountSign) =>
  sign === 'out' && typed !== '' ? `-${typed}` : typed

/**
 * What a new account starts from, typed big on its card. An overdraft: only
 * a « Solde seul » balance goes below zero, as on the web, by its « − » key.
 */
function StartFigure({
  label,
  text,
  overdraft,
  onChange,
}: {
  label: string
  /** The form's value: « 120,50 », or « -120,50 » below zero. */
  text: string
  overdraft: boolean
  onChange: (text: string) => void
}) {
  // The sign chosen before anything is typed.
  const [emptySign, setEmptySign] = useState<AmountSign>('in')
  const typed = text.replace(/^-/, '')
  const below = typed === '' ? emptySign === 'out' : typed !== text
  const sign: AmountSign = overdraft && below ? 'out' : 'in'
  return (
    <View style={{ paddingTop: 10, gap: 2 }}>
      <T size={15.5} color={FAINT}>
        {label}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {overdraft && (
          <SignKey
            sign={sign}
            onTurn={(next) => {
              setEmptySign(next)
              onChange(signedText(typed, next))
            }}
          />
        )}
        <AmountField
          label={label}
          value={typed}
          onChange={(value) => onChange(signedText(value, sign))}
          size={40}
          color={WHITE}
          maxCents={LARGE_AMOUNT_CENTS}
        />
        <T size={40} weight={700} color={FAINT} maxFontSizeMultiplier={1}>
          €
        </T>
      </View>
    </View>
  )
}

/**
 * The account as a card filled with its type's colour (#1276): its name,
 * its bank, and what a new one starts from typed big on it. An account
 * followed by its statements says so instead of a field.
 */
function IdentityCard({
  values,
  creating,
  errors,
  onChange,
}: {
  values: AccountFormValues
  creating: boolean
  errors: AccountFormErrors
  onChange: (change: Partial<AccountFormValues>) => void
}) {
  const theme = useTheme()
  const { icon: Icon, tone } = ACCOUNT_ICONS[values.type]
  const imported = takesFollow(values.type) && values.follow === 'imports'
  const start = creating && !imported ? startLabel(values.type) : null
  const input = {
    placeholderTextColor: FAINT,
    selectionColor: WHITE,
    maxLength: NAME_MAX,
    maxFontSizeMultiplier: LARGEST_TEXT,
    returnKeyType: 'done' as const,
  }
  return (
    <View
      style={{
        gap: 4,
        padding: 20,
        borderRadius: 30,
        backgroundColor: mix(theme[tone], '#000000', DEEP),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon size={20} color={FAINT} />
        <T size={15.5} weight={500} color={FAINT}>
          {ACCOUNT_TYPE_LABELS[values.type]}
        </T>
      </View>
      <TextInput
        {...input}
        accessibilityLabel="Nom du compte"
        placeholder="Nom"
        value={values.name}
        onChangeText={(name) => onChange({ name })}
        style={{
          minHeight: 44,
          fontSize: 24,
          fontFamily: face(700),
          color: WHITE,
        }}
      />
      {values.type !== 'crypto' && (
        <TextInput
          {...input}
          accessibilityLabel={institutionPlaceholder(values.type)}
          placeholder={institutionPlaceholder(values.type)}
          value={values.institution}
          onChangeText={(institution) => onChange({ institution })}
          style={{
            minHeight: 44,
            fontSize: 18,
            fontFamily: face(500),
            color: WHITE,
          }}
        />
      )}
      {start ? (
        <StartFigure
          label={start}
          text={values.value}
          overdraft={takesFollow(values.type)}
          onChange={(value) => onChange({ value })}
        />
      ) : (
        imported && (
          <T size={15.5} color={FAINT} style={{ paddingTop: 10 }}>
            Solde lu sur les relevés
          </T>
        )
      )}
      {(errors.name ?? errors.institution ?? errors.value) && (
        <T size={15.5} weight={600} color={WHITE} accessibilityRole="alert">
          {errors.name ?? errors.institution ?? errors.value}
        </T>
      )}
    </View>
  )
}

/** The white card of rows under it: only what the type asks. */
function TypeRows({
  values,
  creating,
  today,
  errors,
  onChange,
}: {
  values: AccountFormValues
  creating: boolean
  today: string
  errors: AccountFormErrors
  onChange: (change: Partial<AccountFormValues>) => void
}) {
  const theme = useTheme()
  const follow = takesFollow(values.type)
  const value = creating && startsWithValue(values.type)
  const gift = isGiftCardType(values.type)
  if (!follow && !value && !gift) return null
  const refused = errors.date ?? errors.contributions ?? errors.expiresOn
  return (
    <Card style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
      {follow && (
        <SwitchRow
          icon={FileUp}
          color={theme.primary}
          label="Importer ses relevés"
          value={values.follow === 'imports'}
          onChange={(on) => onChange({ follow: on ? 'imports' : 'balance' })}
        />
      )}
      {value && (
        <>
          <DayRow
            icon={CalendarDays}
            color={theme.primary}
            label="Date"
            value={values.date}
            today={today}
            until={today}
            onChange={(date) => onChange({ date })}
          />
          <SettingRow icon={PiggyBank} color={theme.savings}>
            <T size={18} style={{ flex: 1 }}>
              Investi
            </T>
            <TextInput
              accessibilityLabel="Investi à cette date"
              value={values.contributions}
              placeholder="0"
              placeholderTextColor={theme.muted}
              keyboardType="decimal-pad"
              maxFontSizeMultiplier={LARGEST_TEXT}
              onChangeText={(text) => {
                const next = typedText(text, LARGE_AMOUNT_CENTS)
                if (next !== null) onChange({ contributions: next })
              }}
              style={{
                minWidth: 110,
                minHeight: 44,
                textAlign: 'right',
                fontSize: 18,
                fontFamily: face(600),
                color: theme.foreground,
              }}
            />
            <T size={18} color={theme.muted}>
              €
            </T>
          </SettingRow>
        </>
      )}
      {gift && (
        <DayRow
          icon={CalendarClock}
          color={theme.primary}
          label="Expire le"
          value={values.expiresOn}
          today={today}
          from={today}
          onChange={(expiresOn) => onChange({ expiresOn })}
          onClear={() => onChange({ expiresOn: '' })}
        />
      )}
      {refused && (
        <T
          size={15.5}
          weight={500}
          color={theme.destructive}
          accessibilityRole="alert"
          style={{ paddingBottom: 8 }}
        >
          {refused}
        </T>
      )}
    </Card>
  )
}

/**
 * The account's form (#1276): its coloured card, the rows its type asks,
 * and for an account that exists « Archiver » or « Réactiver », a page of
 * the same panel. An archived account is only renamed or reactivated.
 */
export function FormPage({
  account,
  values,
  errors,
  today,
  busy,
  onChange,
  onTypes,
  onArchive,
  onRestore,
  onDelete,
}: {
  /** The account edited; a new one without it. */
  account?: AccountDto
  values: AccountFormValues
  /** Shown once « Enregistrer » was pressed. */
  errors: AccountFormErrors
  today: string
  busy: boolean
  onChange: (change: Partial<AccountFormValues>) => void
  /** A new account: ‹ goes back to « Quel compte ? ». */
  onTypes?: () => void
  onArchive: () => void
  onRestore: () => void
  onDelete: () => void
}) {
  const creating = account === undefined
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        padding: 18,
        paddingTop: 30,
        paddingBottom: 150,
        gap: 16,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {onTypes && (
          <RoundKey
            kind="card"
            label="Retour au choix du compte"
            icon={ChevronLeft}
            onPress={() => {
              haptic.key()
              onTypes()
            }}
          />
        )}
        <T size={22} weight={600} accessibilityRole="header">
          {creating ? 'Nouveau compte' : 'Modifier le compte'}
        </T>
      </View>
      <IdentityCard
        values={values}
        creating={creating}
        errors={errors}
        onChange={onChange}
      />
      {account?.archivedAt == null && (
        <TypeRows
          values={values}
          creating={creating}
          today={today}
          errors={errors}
          onChange={onChange}
        />
      )}
      {account &&
        (account.archivedAt === null ? (
          <Button
            kind="quiet"
            icon={Archive}
            label="Archiver"
            disabled={busy}
            onPress={() => {
              haptic.key()
              onArchive()
            }}
          />
        ) : (
          <Button
            kind="quiet"
            icon={ArchiveRestore}
            label="Réactiver"
            busy={busy}
            onPress={onRestore}
          />
        ))}
      {account && (
        <Button
          kind="danger"
          icon={Trash2}
          label="Supprimer"
          disabled={busy}
          onPress={() => {
            haptic.key()
            onDelete()
          }}
        />
      )}
    </ScrollView>
  )
}
