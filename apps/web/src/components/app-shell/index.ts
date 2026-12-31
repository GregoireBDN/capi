// Public surface of components/app-shell: what the rest of the app uses.
// Import it through this file only; its other files are internal (#971).
export {
  APP_SCROLL_ID,
  appScrollTop,
  appViewportEdges,
  scrollAppBy,
  scrollAppTo,
} from './app-scroll'
export { CHROME_DISC } from './chrome-disc'
export { EnvironmentBadge, EnvironmentStrip } from './EnvironmentBadge'
export { initials } from '@capi/shared/initials'
export { NavigationProgress } from './NavigationProgress'
export {
  type PageAction,
  PageActionsSlotProvider,
  useInShell,
  usePageActionsSlot,
  usePageMonthSlot,
  useRegisterPageAction,
  useSetPageActionsSlot,
  useSetPageMonthSlot,
} from './page-actions'
export { DefaultPageBack, PageBack, type PageBackLink } from './PageBack'
export { PageEdge } from './PageEdge'
export { PageHeader } from './PageHeader'
export { accountPageLead, menuPageLead, PageTile } from './PageTile'
export { PageTitleEnd } from './PageTitleEnd'
export { SIDEBAR_ROW, SIDEBAR_ROW_LOOK } from './sidebar-row'
export { useStuckSection } from './stuck-section'
export { RAIL_ROW, SIDEBAR_ROW, SIDEBAR_ROW_LOOK } from './sidebar-row'
export { useTrailingUnder } from './trailing-fit'
