import { contactTone, initialsOf } from '@capi/shared/people'
import { useQuery } from '@tanstack/react-query'
import { Link2 } from 'lucide-react-native'
import { View } from 'react-native'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { Theme, Tone } from '#/lib/theme'
import { Image } from '#/ui/covered'
import { T } from '#/ui/T'
import { contactPhotoQuery, everyContactQuery } from './queries'

/** The web app's eight, in its order: a name wears the same on both. */
const TONES: readonly Tone[] = [
  'chart1',
  'chart2',
  'chart3',
  'chart4',
  'chart5',
  'chart6',
  'chart7',
  'chart8',
]

/** A contact's colour, always theirs, never a meaning (#359). */
export const personColor = (name: string, theme: Theme): string =>
  theme[TONES[contactTone(name)]]

export function usePersonColor(name: string): string {
  return personColor(name, useTheme())
}

/**
 * The photo of the contact of this name (#1227), or null. Found by name, so
 * every place that shows a contact shows their photo.
 */
function usePersonPhoto(name: string): string | null {
  const on = useModules()('shared-expenses')
  const key = name.trim().toLowerCase()
  const contacts = useQuery({ ...everyContactQuery, enabled: on })
  const contact = contacts.data?.find(
    (one) => one.photoAt && one.name.trim().toLowerCase() === key,
  )
  const photo = useQuery(
    contactPhotoQuery(contact ?? { id: '', photoAt: null }),
  )
  return photo.data ?? null
}

/**
 * A person's disc: their photo when they have one, else their initials on
 * their own colour; `linked`: a small link badge, the contact is linked to a
 * Capi user (#561).
 */
export function PersonDisc({
  name,
  size = 36,
  linked = false,
  ring,
  fill,
  photo: shown,
}: {
  name: string
  size?: number
  linked?: boolean
  /** A border in this colour: the disc sits on a picture. */
  ring?: string
  /** Under the initials instead of the person's colour: the disc sits on it. */
  fill?: string
  /** The editor's own: the photo just picked, or null once taken off. */
  photo?: string | null
}) {
  const theme = useTheme()
  const color = usePersonColor(name)
  const found = usePersonPhoto(name)
  const photo = shown === undefined ? found : shown
  const badge = Math.max(16, Math.round(size * 0.44))
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: fill ?? color,
          borderWidth: ring ? 2 : 0,
          borderColor: ring,
        }}
      >
        {photo ? (
          <Image
            source={{ uri: photo }}
            style={{ width: '100%', height: '100%' }}
          />
        ) : (
          <T
            size={size * 0.38}
            weight={600}
            color="#ffffff"
            allowFontScaling={false}
          >
            {initialsOf(name)}
          </T>
        )}
      </View>
      {linked && (
        <View
          style={{
            position: 'absolute',
            right: -4,
            bottom: -4,
            width: badge,
            height: badge,
            borderRadius: badge / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.primary,
            borderWidth: 2,
            borderColor: theme.card,
          }}
        >
          <Link2
            size={badge * 0.55}
            color={theme.onPrimary}
            strokeWidth={2.6}
          />
        </View>
      )}
    </View>
  )
}
