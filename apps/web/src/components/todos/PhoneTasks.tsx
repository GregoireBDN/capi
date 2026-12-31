import { stepBeside, stepNow, stepStates } from '@capi/shared/todo-run'
import { useRef } from 'react'
import type { TouchEvent } from 'react'
import { AllDone } from './AllDone'
import { StepStrip } from './StepStrip'
import { TaskPlaceContext } from './task-place'
import type { Task } from './tasks-of'
import { useTodoRun } from './use-todo-run'

/** A swipe is this long, and clearly sideways. */
const SWIPE_PX = 60
/** From the screen's edge, it is the browser's way back. */
const EDGE_PX = 28

function useSwipe(onSwipe: (by: 1 | -1) => void) {
  const from = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: ({ touches, target }: TouchEvent) => {
      const { clientX: x, clientY: y } = touches[0]
      // A row that scrolls sideways itself keeps the gesture.
      const scrolls = (target as Element).closest('[role=radiogroup]')
      const edge = x < EDGE_PX || x > window.innerWidth - EDGE_PX
      from.current = touches.length > 1 || edge || scrolls ? null : { x, y }
    },
    onTouchEnd: ({ changedTouches }: TouchEvent) => {
      if (!from.current) return
      const dx = changedTouches[0].clientX - from.current.x
      const dy = changedTouches[0].clientY - from.current.y
      from.current = null
      if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy))
        onSwipe(dx < 0 ? 1 : -1)
    },
  }
}

/**
 * « À faire » on a phone (#1868): the tasks as a row of discs, one card
 * under it. A task done shows the next one by itself; « Plus tard » passes
 * it; a tap on a disc or a swipe goes to any other.
 */
export function PhoneTasks({ tasks }: { tasks: readonly Task[] }) {
  const open = tasks.map(({ key }) => key)
  const { run, goTo, pass } = useTodoRun(open)
  const swipe = useSwipe((by) => {
    const beside = stepBeside(run, open, by)
    if (beside) goTo(beside)
  })
  const now = stepNow(run, open)
  const task = tasks.find(({ key }) => key === now)
  if (!task) return <AllDone left={tasks} onGo={goTo} />
  const steps = stepStates(run, open).map(({ key, state }) => {
    const known = tasks.find((one) => one.key === key)
    return { key, state, title: known?.title, icon: known?.icon }
  })
  return (
    <div>
      {steps.length > 1 && <StepStrip steps={steps} onGo={goTo} />}
      <div
        key={task.key}
        {...swipe}
        className="animate-in fade-in slide-in-from-right-4 pt-2 duration-200 ease-out motion-reduce:animate-none"
      >
        <TaskPlaceContext
          value={{
            look: 'phone',
            task,
            run,
            later: (items) => pass(task.key, items),
          }}
        >
          {task.body}
        </TaskPlaceContext>
      </div>
    </div>
  )
}
