import { accountTileTone } from '@capi/shared/page-tile'
import type { AccountType } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS, TONE_COLORS } from '#/components/shared'
import { PageTile } from './PageTile'

/**
 * An account's picture in its page header: the page's tile with its type's
 * icon, white on its type's full colour (#1636). With `back` the tile is the
 * way back (the owner, 2026-12-18: « intégrer le bouton retour dans le
 * badge »).
 */
export function AccountLogo({
  type,
  back,
}: {
  type: AccountType
  back?: boolean
}) {
  const { icon: Icon } = ACCOUNT_TYPE_ICONS[type]
  const tone = accountTileTone(type)
  return (
    <PageTile
      icon={<Icon />}
      color={tone === 'primary' ? undefined : TONE_COLORS[tone]}
      back={back}
    />
  )
}
