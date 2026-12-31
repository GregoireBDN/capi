import {
  receivablesControllerLinkAdvance,
  receivablesControllerUnlinkAdvance,
} from '#/api'
import type { LinkAdvanceDto } from '#/api/types.gen'
import { unwrap } from '#/lib/queries'

/** Pays shared charges ahead (#1038). */
export const linkAdvance = (body: LinkAdvanceDto) =>
  unwrap(receivablesControllerLinkAdvance({ body, throwOnError: false }))
/** Unlinks an advance not used by its charge yet. */
export const unlinkAdvance = (id: string) =>
  unwrap(
    receivablesControllerUnlinkAdvance({ path: { id }, throwOnError: false }),
  )
