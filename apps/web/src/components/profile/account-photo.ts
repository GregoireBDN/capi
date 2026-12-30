import {
  QueryClientContext,
  queryOptions,
  useQuery,
} from '@tanstack/react-query'
import { useContext } from 'react'
import {
  oidcControllerPhoto,
  oidcControllerTakePhoto,
  userPhotoControllerGet,
  userPhotoControllerRemove,
  userPhotoControllerSet,
} from '#/api'
import { useAuth } from '#/lib/auth-context'
import { lookingAtExample } from '#/lib/example'
import { unwrap } from '#/lib/queries'

/**
 * The account's own photo (#1580): a small square JPEG cut here like a
 * contact's, kept by the API under the user's key and read back as a
 * `data:` URL (the CSP allows no `blob:` image). Read once, then kept
 * until it is changed.
 */
export const accountPhotoKey = (userId: string) =>
  ['profile', 'photo', userId] as const

/** Kept per user: another account signing in here never sees this one's. */
export const accountPhotoQuery = (userId: string) =>
  queryOptions({
    queryKey: accountPhotoKey(userId),
    enabled: userId !== '',
    // The example account has none, and its reads stop at money (#1538).
    queryFn: async () =>
      lookingAtExample()
        ? null
        : (await unwrap(userPhotoControllerGet({ throwOnError: false }))).image,
    staleTime: Infinity,
    retry: false,
  })

/** Sets the photo (a JPEG data URL) or removes it (`null`). */
export function saveAccountPhoto(image: string | null) {
  return unwrap(
    image === null
      ? userPhotoControllerRemove({ throwOnError: false })
      : userPhotoControllerSet({ body: { image }, throwOnError: false }),
  )
}

function useSavedPhoto(): string | null {
  const { user } = useAuth()
  return useQuery(accountPhotoQuery(user?.id ?? '')).data ?? null
}

const noPhoto = (): string | null => null

/**
 * The signed-in user's photo, a `data:` URL, or null. Outside the app (a
 * story, a test without a query client): none.
 */
export function useAccountPhoto(): string | null {
  // One of the two hooks for the whole life of the component: the context
  // never changes under a mounted tree.
  const read = useContext(QueryClientContext) ? useSavedPhoto : noPhoto
  return read()
}

/** Where Google's picture comes back to. */
const ACCOUNT_PAGE = '/settings/account'

/**
 * Google's page to open for « Photo Google » (#1580): the one trip that
 * asks Google for the profile, only when the user asks for their picture.
 */
export async function askGooglePhoto(): Promise<string> {
  const { url } = await unwrap(
    oidcControllerPhoto({
      path: { provider: 'google' },
      body: { back: ACCOUNT_PAGE },
      throwOnError: false,
    }),
  )
  return url
}

/** Google's picture that waits at the API, handed out once, decoded. */
export async function takeGooglePhoto(): Promise<HTMLImageElement> {
  const { image } = await unwrap(
    oidcControllerTakePhoto({
      path: { provider: 'google' },
      body: {},
      throwOnError: false,
    }),
  )
  const picture = new Image()
  picture.src = image
  await picture.decode()
  return picture
}
