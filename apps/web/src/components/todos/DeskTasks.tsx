import { cn } from '@capi/ui'
import { columnsOf } from './columns'
import { TaskPlaceContext } from './task-place'
import type { Task } from './tasks-of'
import { useTodoRun } from './use-todo-run'

/** One column under this width of the page, whatever the screen. */
const TWO_COLUMNS = '@[720px]:grid-cols-[minmax(0,1fr)_minmax(0,1.42fr)]'

/**
 * « À faire » on a computer (#1868, the owner's « tout ouvert sur la
 * page »): every task at once, each done on its own card. What is typed or
 * dropped on the left, what is decided on the right, the small ones where
 * there is room, by two under the wide ones.
 */
export function DeskTasks({ tasks }: { tasks: readonly Task[] }) {
  const { run, pass } = useTodoRun(tasks.map(({ key }) => key))
  const { left, wide, pairs } = columnsOf(tasks)
  const right = wide.length + pairs.length > 0
  const card = (task: Task, className?: string) => (
    <div key={task.key} className={cn('@container min-w-0', className)}>
      <TaskPlaceContext
        value={{
          look: 'computer',
          task,
          run,
          later: (items) => pass(task.key, items),
        }}
      >
        {task.body}
      </TaskPlaceContext>
    </div>
  )
  const both = left.length > 0 && right
  return (
    <div
      className={cn(
        'grid items-start gap-[16px]',
        both ? TWO_COLUMNS : 'max-w-[600px]',
      )}
    >
      {left.length > 0 && (
        <div className="grid min-w-0 gap-[16px]">
          {left.map((task) => card(task))}
        </div>
      )}
      {right && (
        <div className="grid min-w-0 grid-cols-2 gap-[16px]">
          {wide.map((task) => card(task, 'col-span-2'))}
          {pairs.map((task, index) =>
            card(
              task,
              // Alone on its line, it takes it whole.
              index === pairs.length - 1 && index % 2 === 0
                ? 'col-span-2'
                : undefined,
            ),
          )}
        </div>
      )}
    </div>
  )
}
