import { editedLayout } from '@capi/shared/dashboard'
import type { DashboardWidgetDto } from '#/api/types.gen'
import { useModules } from '#/lib/modules'

/**
 * The saved layout as « Personnaliser » edits it (#982), without a retired
 * element nor a switched-off module's (`editedLayout`).
 */
export function useEditedLayout(widgets: readonly DashboardWidgetDto[]) {
  const isOn = useModules()
  return { ...editedLayout(widgets, isOn), isOn }
}
