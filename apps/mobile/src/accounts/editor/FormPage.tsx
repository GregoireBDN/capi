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
import { figureWidth, LARGE_AMOUNT_CENTS } from '@capi/shared/amounts'
import { formatCents } from '@capi/shared/money'
import type { AmountSign } from '@capi/shared/amounts'
import {
  Archive,
  ArchiveRestore,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  FileText,
  FileUp,
  PiggyBank,
  Trash2,
} from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import { AmountField } from '#/add/AmountField'
import { SMALL_SIGN, SignSwitch } from '#/amount/SignSwitch'
import { typedText } from '#/lib/typed-text'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { mix, useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChequePaper } from '#/ui/ChequePaper'
import { RoundKey } from '#/ui/RoundKey'
import { SettingRow, SwitchRow } from '#/ui/SettingRow'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T, TIGHT_TEXT } from '#/ui/T'
import { DayRow } from './DayRow'

/** White text keeps 4.5:1 on every type's colour, darkened this much. */
const DEEP = 0.62
const WHITE = '#ffffff'
const PALE = '#ffffffd9'
/** A field on the cheque: a paler patch of its colour. */
const PATCH = '#ffffff26'
const STUB = 86

/** The typed amount with its sign: « -120,50 » for an overdraft. */
const signedText = (typed: string, sign: AmountSign) =>
  sign === 'out' && typed !== '' ? `-${typed}` : typed

/** The starting figure's size, and what it leaves beside it on the cheque. */
const FIGURE = 44
const BESIDE = 166
/** « € » after it, in widths of the figure, and its letters' own spacing. */
const EURO = 0.5
const SPACED = 1.05

/**
 * What a new account starts from, typed as the cheque's figure. An
 * overdraft: only a « Solde seul » balance goes below zero, as on the web,
 * by the switch that is its sign.
 */
function StartFigure({
  label,
  text,
  overdraft,
  ink,
  onChange,
}: {
  label: string
  /** The form's value: « 120,50 », or « -120,50 » below zero. */
  text: string
  overdraft: boolean
  /** The cheque's colour. */
  ink: string
  onChange: (text: string) => void
}) {
  // The sign chosen before anything is typed.
  const [emptySign, setEmptySign] = useState<AmountSign>('in')
  const typed = text.replace(/^-/, '')
  const below = typed === '' ? emptySign === 'out' : typed !== text
  const sign: AmountSign = overdraft && below ? 'out' : 'in'
  // Smaller as it grows, so it always fits the cheque.
  const { width } = useWindowDimensions()
  const room = width - BESIDE - (overdraft ? SMALL_SIGN + 8 : 0)
  const size = Math.min(FIGURE, room / ((figureWidth(typed) + EURO) * SPACED))
  return (
    <View style={{ paddingTop: 4, gap: 10 }}>
      <T size={13.5} color={PALE} numberOfLines={1}>
        {label}
      </T>
      <View
        style={{
          minHeight: 52,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        {overdraft && (
          <SignSwitch
            cardInk={ink}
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
          size={size}
          weight="figure"
          color={WHITE}
          maxCents={LARGE_AMOUNT_CENTS}
        />
        <T
          size={size}
          weight="figure"
          color={PALE}
          maxFontSizeMultiplier={1}
          accessibilityElementsHidden
        >
          €
        </T>
      </View>
    </View>
  )
}

/**
 * The account drawn like Salaire's cheque (#1530, the owner's « A · Chèque
 * à talon », 2026-12-27, after the plain card of #1276): the same paper in
 * its type's colour, a stub with the type's icon and name, the perforation,
 * then its name and its bank typed on it and what a new one starts from as
 * the figure. An account followed by its statements says so in its place,
 * as tall, so the switch never moves the panel.
 */
function IdentityCard({
  values,
  creating,
  balanceCents,
  errors,
  onChange,
}: {
  values: AccountFormValues
  creating: boolean
  /** Of an account that exists. */
  balanceCents?: number | null
  errors: AccountFormErrors
  onChange: (change: Partial<AccountFormValues>) => void
}) {
  const theme = useTheme()
  const { icon: Icon, tone } = ACCOUNT_ICONS[values.type]
  const colour = mix(theme[tone], '#000000', DEEP)
  const imported = takesFollow(values.type) && values.follow === 'imports'
  const start = creating && !imported ? startLabel(values.type) : null
  const input = {
    placeholderTextColor: PALE,
    selectionColor: WHITE,
    maxLength: NAME_MAX,
    maxFontSizeMultiplier: LARGEST_TEXT,
    returnKeyType: 'done' as const,
  }
  const field = {
    minHeight: 44,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 0,
    color: WHITE,
    backgroundColor: PATCH,
  }
  const refused = errors.name ?? errors.institution ?? errors.value
  return (
    <View
      style={{
        flexDirection: 'row',
        overflow: 'hidden',
        borderRadius: 22,
        boxShadow: theme.shadow,
      }}
    >
      {/* Lighter only in the corner the stub's white disc sits in. */}
      <ChequePaper
        color={colour}
        light={mix(theme[tone], '#000000', 0.76)}
        deep={mix(theme[tone], '#000000', 0.44)}
      />
      <View
        style={{
          width: STUB,
          alignItems: 'center',
          gap: 8,
          paddingVertical: 16,
          paddingHorizontal: 8,
          backgroundColor: '#0000001f',
          // The perforation between stub and cheque.
          borderRightWidth: 2,
          borderRightColor: '#ffffff80',
          borderStyle: 'dotted',
        }}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: WHITE,
          }}
        >
          <Icon size={22} color={colour} />
        </View>
        <View style={{ flex: 1, minHeight: 4 }} />
        <T
          size={12.5}
          weight={600}
          color={PALE}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ textAlign: 'center', lineHeight: 15 }}
        >
          {ACCOUNT_TYPE_LABELS[values.type]}
        </T>
      </View>
      <View style={{ flex: 1, padding: 16, paddingLeft: 14, gap: 8 }}>
        <TextInput
          {...input}
          accessibilityLabel="Nom du compte"
          placeholder="Nom"
          value={values.name}
          onChangeText={(name) => onChange({ name })}
          style={{ ...field, fontSize: 19, fontFamily: face(600) }}
        />
        {values.type !== 'crypto' && (
          <TextInput
            {...input}
            accessibilityLabel={institutionPlaceholder(values.type)}
            placeholder={institutionPlaceholder(values.type)}
            value={values.institution}
            onChangeText={(institution) => onChange({ institution })}
            style={{ ...field, fontSize: 16, fontFamily: face(400) }}
          />
        )}
        {start ? (
          <StartFigure
            label={start}
            text={values.value}
            overdraft={takesFollow(values.type)}
            ink={colour}
            onChange={(value) => onChange({ value })}
          />
        ) : imported ? (
          <View style={{ paddingTop: 4, gap: 10 }}>
            <T size={13.5} color={PALE} numberOfLines={1}>
              Solde
            </T>
            <View
              style={{
                minHeight: 52,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <FileText size={20} color={WHITE} />
              <T size={16} weight={500} color={WHITE} style={{ flex: 1 }}>
                Solde lu sur les relevés
              </T>
            </View>
          </View>
        ) : (
          // An account that exists: its balance, as on the web.
          balanceCents != null && (
            <T
              size={38}
              weight="figure"
              color={WHITE}
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={TIGHT_TEXT}
              style={{ paddingTop: 4, lineHeight: 52 }}
            >
              {formatCents(balanceCents)}
            </T>
          )
        )}
        {refused && (
          <T size={15.5} weight={600} color={WHITE} accessibilityRole="alert">
            {refused}
          </T>
        )}
      </View>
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
        balanceCents={account?.balanceCents}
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
