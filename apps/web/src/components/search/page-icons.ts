import {
  BitcoinIcon,
  CalendarRangeIcon,
  FileIcon,
  LineChartIcon,
  ListChecksIcon,
  NotebookPenIcon,
  SettingsIcon,
  SmartphoneIcon,
  TrendingUpIcon,
  WaypointsIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ComponentType } from 'react'
import { NAV_ITEMS } from '#/components/app-nav'
import { settingsIcon } from '#/components/settings'
import { ROUTES } from '#/lib/routes'

/** The pages reached from another page, which the navigation does not name. */
const OTHER_PAGES: Partial<Record<string, LucideIcon>> = {
  [ROUTES.yearAhead]: CalendarRangeIcon,
  [ROUTES.yearReview]: NotebookPenIcon,
  [ROUTES.netWorth]: LineChartIcon,
  [ROUTES.crypto]: BitcoinIcon,
  [ROUTES.forecast]: TrendingUpIcon,
  '/money-flow': WaypointsIcon,
  [ROUTES.todo]: ListChecksIcon,
  [ROUTES.toConfirm]: SmartphoneIcon,
  [ROUTES.settings]: SettingsIcon,
}

/**
 * A page's icon in the search (#1570): the navigation's, else its settings
 * screen's, so a page has one icon wherever it is named.
 */
export function pageIcon(path: string): ComponentType<{ className?: string }> {
  return (
    NAV_ITEMS.find((item) => item.to === path)?.icon ??
    settingsIcon(path) ??
    OTHER_PAGES[path] ??
    FileIcon
  )
}
