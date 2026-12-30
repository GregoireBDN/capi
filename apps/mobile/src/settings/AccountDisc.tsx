import { initials } from '@capi/shared/initials'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { View } from 'react-native'
import {
  userPhotoControllerGet,
  userPhotoControllerRemove,
  userPhotoControllerSet,
} from '#/api'
import { lookingAtExample } from '#/lib/example'
import { dataOf, queryClient, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Image } from '#/ui/covered'

/**
 * The account's own photo (#1580): a small square JPEG cut on the phone,
 * kept by the API under the user's key, read once and kept until it
 * changes. Gone from the phone with the session, like every other read.
 */
const PHOTO = ['profile', 'photo'] as const

const accountPhotoQuery = queryOptions({
  queryKey: PHOTO,
  // The example account has none (#1538).
  queryFn: async () =>
    lookingAtExample()
      ? null
      : (await dataOf(userPhotoControllerGet<true>())).image,
  staleTime: Infinity,
  retry: false,
})

/** Sets the photo (a `data:` address) or takes it off, shown everywhere at once. */
export async function saveAccountPhoto(image: string | null) {
  await (image === null
    ? userPhotoControllerRemove<true>()
    : userPhotoControllerSet<true>({ body: { image } }))
  queryClient.setQueryData(PHOTO, image)
}

/** The signed-in user's photo, or null. */
export function useAccountPhoto(): string | null {
  const signedIn = Boolean(useMe().data)
  return useQuery({ ...accountPhotoQuery, enabled: signedIn }).data ?? null
}

/**
 * The signed-in user's disc: their photo when they have one, else their
 * initials on the primary colour. `photo` shows another picture than the
 * saved one (`null`: none).
 */
export function AccountDisc({
  name,
  size,
  photo,
}: {
  name: string
  size: number
  photo?: string | null
}) {
  const theme = useTheme()
  const saved = useAccountPhoto()
  const shown = photo === undefined ? saved : photo
  if (!shown) {
    return (
      <Disc letters={initials(name)} color={theme.primary} solid size={size} />
    )
  }
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: 'hidden',
        backgroundColor: theme.skeleton,
      }}
    >
      <Image
        source={{ uri: shown }}
        style={{ width: '100%', height: '100%' }}
      />
    </View>
  )
}
