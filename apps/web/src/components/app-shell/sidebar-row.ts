import { cn, sidebarMenuButtonVariants } from '@capi/ui'

/** A sidebar row's icon and its two states, over `SidebarMenuButton`'s look. */
export const SIDEBAR_ROW_LOOK = cn(
  // Page icons a little larger than the menu default (#386).
  '[&_svg]:size-[1.1rem]',
  // The current page in the light blue of the month's tab (#505, the
  // owner's « A · Bleu clair »), its icon in the primary colour; hover on the
  // neutral glass fill: two looks, so a hovered row beside the current one
  // reads as such (#386).
  'hover:bg-glass-fill hover:text-sidebar-foreground',
  'data-active:bg-month-band data-active:text-sidebar-foreground data-active:font-semibold data-active:hover:bg-month-band data-active:[&_svg]:text-primary',
)

/**
 * The row in the app's column, its icons the same size open and folded
 * (#386: the owner found the folded ones far too big). Folded, 44px square
 * buttons centred in the column (`routes/_app.tsx` sets `--rail-button`).
 */
export const RAIL_ROW = cn(
  SIDEBAR_ROW_LOOK,
  'group-data-[collapsible=icon]:size-(--rail-button)!',
  // Centred in the column, under the header's logo and the groups' rules.
  'group-data-[collapsible=icon]:mx-auto',
  'group-data-[collapsible=icon]:p-0!',
  'group-data-[collapsible=icon]:justify-center',
  // The name stays for screen readers but takes no room: the icon centres.
  'group-data-[collapsible=icon]:[&>span]:sr-only',
)

/**
 * The same row whole, for a column without `SidebarProvider`: the admin
 * site's (#1682), which never folds.
 */
export const SIDEBAR_ROW = cn(
  sidebarMenuButtonVariants(),
  SIDEBAR_ROW_LOOK,
  'text-sidebar-foreground',
)
