import type { ModuleId } from '@capi/shared/modules'
import type { DashboardWidgetDto, DashboardWidgetType } from '#/api/types.gen'
import { useModules } from '#/lib/modules'
import { CATALOGUE_ORDER, isElementShown } from './catalogue'

/**
 * The saved layout as « Personnaliser » edits it (#982): the elements
 * shown, and those of switched-off modules, neither listed nor offered,
 * kept after the others when it saves. « À faire » left the dashboard
 * (#949): an old layout's element is neither listed nor kept.
 */
export function useEditedLayout(widgets: readonly DashboardWidgetDto[]) {
  const isOn = useModules()
  const kept = widgets.filter((widget) => widget.type !== 'todo')
  return {
    saved: kept.filter((widget) => isElementShown(widget.type, isOn)),
    unseen: kept.filter((widget) => !isElementShown(widget.type, isOn)),
    isOn,
  }
}

/** The catalogue's elements not on the dashboard yet, of modules on. */
export function missingElements(
  placed: ReadonlySet<DashboardWidgetType>,
  unseen: readonly DashboardWidgetDto[],
  isOn: (id: ModuleId) => boolean,
): DashboardWidgetType[] {
  return CATALOGUE_ORDER.filter(
    (type) =>
      !placed.has(type) &&
      !unseen.some((widget) => widget.type === type) &&
      isElementShown(type, isOn),
  )
}
