import {
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import { currentDay } from '#/lib/calendar'
import { TodoList } from './TodoList'
import type { Todo } from '#/components/dashboard/glance'

/**
 * « À faire » as a sheet (#949): every task waiting, one
 * row each; a tap on a row opens its page and closes the sheet.
 */
export function TodoSheet({
  todos,
  open,
  onOpenChange,
}: {
  todos: Todo[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  // From the bottom on a phone, in the middle on a computer.
  const isMobile = useIsMobile()
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={isMobile ? 'bottom' : 'center'}
        className="max-h-[85dvh] data-[side=bottom]:pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <SheetBar title="À faire" />
        <SheetDescription className="sr-only">Ce qui attend.</SheetDescription>
        {/* A row is a link: following it closes the sheet. */}
        <div
          onClickCapture={(event) => {
            if ((event.target as HTMLElement).closest('a')) onOpenChange(false)
          }}
          className="overflow-y-auto px-3"
        >
          <TodoList todos={todos} today={currentDay()} />
        </div>
      </SheetContent>
    </Sheet>
  )
}
