import { formatMonth } from '@capi/shared/calendar'
import { kmText } from '@capi/shared/fuel'
import { CarFront, Fuel, Gauge, Plus, Route, X } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { FuelMonthDto, FuelShareDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { shortCents } from '#/owed/format'
import { FirstPage } from '#/settle/Parts'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { RoundKey } from '#/ui/RoundKey'
import { T, TIGHT_TEXT } from '#/ui/T'
import { change } from './change'
import { CarBadge, PotBar } from './PotBar'
import { removeAway, removeExtraTrip, removeTrip } from './queries'
import { Who } from './Who'

/** What the month's panel turns to. */
export type MonthForm = 'trip' | 'extra' | 'away'

type PerKm = NonNullable<FuelMonthDto['perKm']>

/** One line of the month: its picture, its words, its figure, its ✕. */
function Line({
  picture,
  figure,
  remove,
  children,
}: {
  picture: ReactNode
  figure?: string
  /** What ✕ says and does, while the month is not shared out. */
  remove?: { label: string; run: () => Promise<unknown> } | false
  children: ReactNode
}) {
  return (
    <View
      style={{
        minHeight: 56,
        gap: 13,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <View style={{ width: 40, alignItems: 'center' }}>{picture}</View>
      <View style={{ flex: 1 }}>{children}</View>
      {figure && (
        <T size={18} tabular numberOfLines={1}>
          {figure}
        </T>
      )}
      {remove && (
        <RoundKey
          label={remove.label}
          icon={X}
          onPress={() => {
            haptic.key()
            void change(remove.run)
          }}
        />
      )}
    </View>
  )
}

/** Each one's km of the month, side by side (« Au km »). */
function KmLine({ perKm, name }: { perKm: PerKm; name: string }) {
  const theme = useTheme()
  const km = (value: number) => (
    <T size={18} weight={500} tabular numberOfLines={1}>
      {kmText(value)}
    </T>
  )
  const side = { gap: 9, flexDirection: 'row', alignItems: 'center' } as const
  return (
    <View style={{ gap: 6 }}>
      <View
        accessible
        accessibilityLabel={`Vous ${kmText(perKm.ownerKm)}, ${name} ${kmText(perKm.contactKm)}`}
        style={{ ...side, justifyContent: 'space-between' }}
      >
        <View style={side}>
          <Who driver="me" name={name} />
          {km(perKm.ownerKm)}
        </View>
        <Route size={18} color={theme.muted} />
        <View style={side}>
          {km(perKm.contactKm)}
          <Who driver="contact" name={name} />
        </View>
      </View>
      {perKm.undeclaredKm > 0 && (
        // « Vérifier au compteur » (#965): read, not declared, half each.
        <View style={{ ...side, gap: 6, justifyContent: 'center' }}>
          <Gauge size={15} color={theme.muted} />
          <T size={15.5} color={theme.muted} tabular>
            {`+${kmText(perKm.undeclaredKm)} au compteur, moitié chacun`}
          </T>
        </View>
      )}
    </View>
  )
}

/** The fills by car, the trips in the other's car, the month's exceptions. */
function Lines({ share, month }: { share: FuelShareDto; month: FuelMonthDto }) {
  const theme = useTheme()
  const name = share.contactName
  const carOf = (id: string | null) => share.cars.find((car) => car.id === id)
  const open = !month.written
  const { extras = [], away = [] } = month.perKm ?? {}
  const count =
    month.fills.length + month.trips.length + extras.length + away.length
  if (count === 0) return null
  return (
    <Card style={{ paddingVertical: 4, paddingLeft: 12, paddingRight: 8 }}>
      {month.fills.map((fill) => {
        const car = carOf(fill.carId)
        return (
          <Line
            key={fill.transactionId}
            picture={<CarBadge car={car} contactName={name} />}
            figure={shortCents(fill.amountCents)}
          >
            <T size={18} numberOfLines={1}>
              {car?.name ?? 'Plein'}
              <T size={16} color={theme.muted}>
                {` · ${shortDay(fill.bookingDate)}`}
              </T>
            </T>
          </Line>
        )
      })}
      {month.trips.map((trip) => (
        <Line
          key={trip.id}
          picture={<Who driver={trip.borrower} name={name} />}
          figure={shortCents(trip.cents)}
          remove={
            open && {
              label: 'Retirer ce trajet',
              run: () => removeTrip(trip.id),
            }
          }
        >
          <T size={18} numberOfLines={1}>
            {`${carOf(trip.carId)?.name ?? 'Voiture'} · ${kmText(trip.km)}`}
          </T>
        </Line>
      ))}
      {away.map((row) => (
        <Line
          key={row.id}
          picture={<Who driver={row.driver} name={name} />}
          remove={open && { label: 'Retirer', run: () => removeAway(row.id) }}
        >
          <T size={18} color={theme.muted} numberOfLines={1}>
            Pas de voiture
          </T>
        </Line>
      ))}
      {extras.map((extra) => {
        const habit = share.habits.find((row) => row.id === extra.habitId)
        const car = carOf(extra.carId)
        return (
          <Line
            key={extra.id}
            picture={<Who driver={habit?.driver ?? 'me'} name={name} />}
            remove={
              open && {
                label: 'Retirer ce trajet',
                run: () => removeExtraTrip(extra.id),
              }
            }
          >
            <T size={18} numberOfLines={1}>
              {habit?.name ?? 'Trajet'}
              {car && (
                <T size={16} color={theme.muted}>{` · en ${car.name}`}</T>
              )}
            </T>
          </Line>
        )
      })}
    </Card>
  )
}

/** What can still be noted while the month is not shared out. */
function Keys({
  share,
  month,
  onOpen,
}: {
  share: FuelShareDto
  month: FuelMonthDto
  onOpen: (form: MonthForm) => void
}) {
  if (month.written) return null
  const open = (form: MonthForm) => () => {
    haptic.open()
    onOpen(form)
  }
  if (share.mode === 'per_km')
    return (
      <View style={{ gap: 8 }}>
        <Button
          kind="quiet"
          icon={Plus}
          label="Un trajet de plus"
          disabled={share.habits.length === 0}
          onPress={open('extra')}
        />
        <Button
          kind="quiet"
          icon={CarFront}
          label="Sans voiture"
          onPress={open('away')}
        />
      </View>
    )
  if (share.mode !== 'own_car' || share.cars.length === 0) return null
  return (
    <Button
      kind="quiet"
      icon={Route}
      label="J’ai pris l’autre voiture"
      onPress={open('trip')}
    />
  )
}

/**
 * A fuel month of a person's page (#963): the pot and its split, the fills
 * by car, the trips in the other's car; « J’ai pris l’autre voiture »
 * while the month is not shared out (« Chacun sa voiture » only); « Au km »
 * (#964) each one's km and the month's exceptions, « Un trajet de plus »
 * and « Sans voiture ».
 */
export function MonthPage({
  share,
  month,
  onOpen,
}: {
  share: FuelShareDto
  month: FuelMonthDto
  onOpen: (form: MonthForm) => void
}) {
  const theme = useTheme()
  const name = share.contactName
  return (
    <FirstPage title={`Essence · ${formatMonth(month.month).toLowerCase()}`}>
      <View
        style={{
          gap: 9,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Fuel size={26} color={theme.warning} />
        <T
          size={36}
          weight={600}
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {shortCents(month.potCents)}
        </T>
      </View>
      <PotBar
        potCents={month.potCents}
        contactCents={month.contactCents}
        contactName={name}
      />
      {month.perKm && <KmLine perKm={month.perKm} name={name} />}
      {month.contactCents < 0 && (
        <T
          size={17}
          weight={600}
          color={theme.amber}
          style={{ textAlign: 'center' }}
        >
          {`Vous lui devez ${shortCents(-month.contactCents)}`}
        </T>
      )}
      <Lines share={share} month={month} />
      <Keys share={share} month={month} onOpen={onOpen} />
    </FirstPage>
  )
}
