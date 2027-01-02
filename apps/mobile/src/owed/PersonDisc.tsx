import { PAGE_TILE_CORNER } from '@capi/shared/page-tile'
import { initialsOf } from '@capi/shared/people'
import { useQuery } from '@tanstack/react-query'
import { Link2 } from 'lucide-react-native'
import { View } from 'react-native'
import { useModules } from '#/lib/queries'
import { deep, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Image } from '#/ui/covered'
import { T } from '#/ui/T'
import { contactPhotoQuery, everyContactQuery } from './queries'

/**
 * Beside the user's own blue, in a bar two people share or on the square of
 * a car: the same blue gone deep, so the two stay apart.
 */
export const contactPart = (theme: Theme): string => deep(theme.primary)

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
 * the one blue of every badge; `linked`: a small link badge, the contact is linked to a
 * Capi user (#561). `tile`: the square of every page's title (#1636, #1557).
 */
export function PersonDisc({
  name,
  size = 36,
  linked = false,
  tile = false,
  ring,
  photo: shown,
}: {
  name: string
  size?: number
  linked?: boolean
  /** Beside a page's title, in the shape of the other pages' tiles. */
  tile?: boolean
  /** A border in this colour: the disc sits on a picture. */
  ring?: string
  /** The editor's own: the photo just picked, or null once taken off. */
  photo?: string | null
}) {
  const theme = useTheme()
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
          borderRadius: tile ? size * PAGE_TILE_CORNER : size / 2,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.primary,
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
            color={theme.onPrimary}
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
