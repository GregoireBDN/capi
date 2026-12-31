import { createPortal } from 'react-dom'
import { useId } from 'react'
import {
  Button,
  CountPill,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  NotificationDot,
  Spinner,
  cn,
} from '@capi/ui'
import { EllipsisVerticalIcon } from 'lucide-react'
import { CHROME_DISC } from './chrome-disc'
import {
  useInShell,
  usePageActionsSlot,
  useRegisteredPageActions,
} from './page-actions'
import type { PageAction } from './page-actions'

/**
 * The page's own actions, then the « add » of its sections: the header's
 * « ⋮ » menu, or buttons beside the title outside the shell.
 */
export function HeaderActions({ actions }: { actions: readonly PageAction[] }) {
  const inShell = useInShell()
  const slot = usePageActionsSlot()
  const registered = useRegisteredPageActions()
  if (!inShell) return <ActionButtons actions={actions} />
  const menu = [...actions, ...registered].filter(
    (action, index, all) =>
      all.findIndex((other) => other.label === action.label) === index,
  )
  // They need JavaScript anyway: the menu appears once the header has
  // mounted.
  if (slot === null || menu.length === 0) return null
  return createPortal(<PageActionsMenu actions={menu} />, slot)
}

function ActionButtons({ actions }: { actions: readonly PageAction[] }) {
  if (actions.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((action) => (
        <Button
          key={action.label}
          variant={action.primary ? 'primary' : 'secondary'}
          outline={!action.primary}
          iconStart={action.icon}
          loading={action.loading}
          disabled={action.disabled}
          onClick={action.onSelect}
        >
          {action.label}
        </Button>
      ))}
    </div>
  )
}

/**
 * The page's actions in the header: « ⋮ » named « Actions de la page »,
 * opening a menu of them, the main one first.
 */
function PageActionsMenu({ actions }: { actions: readonly PageAction[] }) {
  const ordered = [
    ...actions.filter((action) => action.primary),
    ...actions.filter((action) => !action.primary),
  ]
  const busy = actions.some((action) => action.loading)
  // Something waits behind an item (#393): a dot on the « ⋮ », seen
  // without opening the menu (its number is on the item), said to screen
  // readers after the button's name.
  const counted = actions.filter(
    (action) => action.count && action.count.value > 0,
  )
  const waiting = counted.length > 0
  const countId = useId()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          // A light filled disc, neither outlined nor tinted like a chosen
          // item, so its dot shows (#393, the owner); round like the
          // avatar and the month's arrows (#434); white and raised in E (#1088).
          iconOnly
          aria-label="Actions de la page"
          aria-describedby={waiting ? countId : undefined}
          title="Actions de la page"
          className={cn(
            CHROME_DISC,
            'rounded-full bg-clip-border [&_svg]:size-[20px]',
          )}
        >
          {busy ? <Spinner /> : <EllipsisVerticalIcon />}
          {waiting && (
            <NotificationDot
              data-testid="page-actions-count"
              labelId={countId}
              label={counted.map((action) => action.count?.label).join(', ')}
            />
          )}
        </Button>
      </DropdownMenuTrigger>
      {/* As wide as its labels (not the icon trigger), within the screen. */}
      <DropdownMenuContent
        align="end"
        className="w-max max-w-(--radix-dropdown-menu-content-available-width)"
      >
        {ordered.map((action) => (
          <DropdownMenuItem
            key={action.label}
            disabled={action.disabled || action.loading}
            onSelect={action.onSelect}
          >
            {action.loading ? <Spinner /> : action.icon}
            {action.label}
            {action.count && action.count.value > 0 && (
              <CountPill
                value={action.count.value}
                label={action.count.label}
                className="ml-auto"
              />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
