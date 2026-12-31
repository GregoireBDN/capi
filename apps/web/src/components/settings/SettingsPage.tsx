import { SETTINGS } from '@capi/shared/settings-list'
import { Link } from '@tanstack/react-router'
import { ChevronRightIcon, SettingsIcon } from 'lucide-react'
import type { UserDto } from '#/api/types.gen'
import { PageHeader, PageTile } from '#/components/app-shell'
import type { PageBackLink } from '#/components/app-shell'
import { AccountAvatar } from '#/components/profile'
import { usePageBeforeSettings } from '#/lib/page-before-settings'
import { ROUTES } from '#/lib/routes'
import { PhoneSignOut } from './PhoneAccountSettings'
import { SETTING_ROUTES } from './settings-icons'
import { SettingsGroup, SettingsLinkRow } from './SettingsList'
import { useSettingBlocks, useSettingValues } from './use-settings'

/**
 * Réglages (#300; the owner's « Blocs et icônes pleines », #1643): like a
 * phone's own settings, the user on top, then blocks of rows, a solid icon
 * in the block's colour, the name, what is set now on the right. On a
 * computer the list is the app's column (`SettingsNav`) and this page
 * is not shown. A phone has no avatar in its header since #714 and signs out
 * here. Deleting the account is reached from Compte.
 */
export function SettingsPage({ user }: { user: UserDto }) {
  const blocks = useSettingBlocks(user)
  const values = useSettingValues()
  const before = usePageBeforeSettings()

  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Réglages"
        // Opened from any page by the header's wheel: back to that page.
        back={{ label: 'la page d’avant', ...before } as PageBackLink}
        leading={<PageTile icon={<SettingsIcon />} back />}
      />

      <div className="space-y-4">
        <Link
          to={ROUTES.settingsAccount}
          className="card-surface rounded-card focus-visible:ring-ring/50 flex min-h-[80px] items-center gap-3 p-3 no-underline outline-none focus-visible:ring-3"
        >
          <AccountAvatar name={user.name} size="lg" />
          <span className="min-w-0 flex-1">
            <span className="sr-only">Compte </span>
            <span className="text-foreground line-clamp-2 text-lg leading-tight break-words font-semibold">
              {user.name}
            </span>
            <span className="text-muted-foreground block truncate text-sm">
              {user.email}
            </span>
          </span>
          <ChevronRightIcon
            aria-hidden
            className="text-muted-foreground size-4 shrink-0"
          />
        </Link>

        {blocks.map(({ label, tone, items }) => (
          <SettingsGroup key={label} label={label}>
            {items.map((id) => (
              <SettingsLinkRow
                key={id}
                to={SETTING_ROUTES[id]}
                glyph={SETTINGS[id].glyph}
                tone={tone}
                title={SETTINGS[id].label}
                value={values[id]}
              />
            ))}
          </SettingsGroup>
        ))}

        <PhoneSignOut />
      </div>
    </div>
  )
}
