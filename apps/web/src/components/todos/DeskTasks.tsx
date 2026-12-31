import { cn } from '@capi/ui'
import { stepNow, stepStates } from '@capi/shared/todo-run'
import type { StepState } from '@capi/shared/todo-run'
import { CheckIcon, ChevronRightIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { AllDone } from './AllDone'
import { TaskCount, TaskDisc } from './TaskCard'
import { TaskPlaceContext } from './task-place'
import type { Task } from './tasks-of'
import { useSeenTitles } from './use-seen-titles'
import { useTodoRun } from './use-todo-run'

/**
 * « À faire » on a computer (#1868, the owner's « on sait pas c'est quoi
 * l'ordre »): one numbered path from top to bottom. The task in front is
 * open and done on its card, the others are a row each, a click away; one
 * done is ticked and the next one opens by itself.
 */
export function DeskTasks({ tasks }: { tasks: readonly Task[] }) {
  const open = tasks.map(({ key }) => key)
  const { run, goTo, pass } = useTodoRun(open)
  const titles = useSeenTitles(tasks)
  const now = stepNow(run, open)
  const front = useInSight(now)
  if (now === null) return <AllDone left={tasks} onGo={goTo} />
  const steps = stepStates(run, open)
  return (
    <ol aria-label="Étapes" className="max-w-[820px]">
      {steps.map(({ key, state }, index) => {
        const task = tasks.find((one) => one.key === key)
        return (
          <li
            key={key}
            ref={state === 'now' ? front : undefined}
            tabIndex={-1}
            aria-current={state === 'now' ? 'step' : undefined}
            className="relative flex scroll-my-28 gap-[20px] pb-[12px] outline-none last:pb-0"
          >
            {index < steps.length - 1 && (
              <span
                aria-hidden
                // From this disc's middle to the next one's.
                className="bg-primary/20 absolute top-[33px] -bottom-[33px] left-[21.5px] w-[3px]"
              />
            )}
            <StepNumber value={index + 1} state={state} />
            {state === 'now' && task ? (
              <div className="animate-in fade-in @container min-w-0 flex-1 duration-200 ease-out motion-reduce:animate-none">
                <TaskPlaceContext
                  value={{
                    look: 'computer',
                    task,
                    run,
                    later: (items) => pass(key, items),
                  }}
                >
                  {task.body}
                </TaskPlaceContext>
              </div>
            ) : task ? (
              <StepRow
                task={task}
                passed={run.passed.includes(key)}
                onOpen={() => goTo(key)}
              />
            ) : (
              <p className="text-muted-foreground flex min-h-[66px] flex-1 items-center pl-[76px] text-[19px] font-semibold tracking-[-0.02em]">
                {titles[key]}
              </p>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/**
 * The step that comes in front is brought into sight, as those above it
 * just closed, and takes the focus its row or its key held.
 */
function useInSight(now: string | null) {
  const front = useRef<HTMLLIElement>(null)
  const before = useRef(now)
  useEffect(() => {
    if (before.current === now) return
    before.current = now
    front.current?.scrollIntoView({ block: 'nearest' })
    if (document.activeElement === document.body)
      front.current?.focus({ preventScroll: true })
  }, [now])
  return front
}

/** The step's place on the path, ticked once done. */
function StepNumber({ value, state }: { value: number; state: StepState }) {
  return (
    <span
      className={cn(
        'relative mt-[10px] grid size-[46px] shrink-0 place-items-center rounded-full text-[21px] font-semibold tabular-nums',
        state === 'now'
          ? // Beside the name of the open card, a little lower than a row's.
            'bg-primary text-primary-foreground ring-primary/22 mt-[20px] ring-[5px]'
          : 'card-surface text-primary',
      )}
    >
      {state === 'done' ? (
        <CheckIcon
          role="img"
          aria-label="Étape faite"
          className="size-[24px]"
          strokeWidth={3}
        />
      ) : (
        <span className="cap-trim">{value}</span>
      )}
    </span>
  )
}

/** A task that waits: its name, how many, a click opens it in its place. */
function StepRow({
  task: { title, icon, count = 0 },
  passed,
  onOpen,
}: {
  task: Task
  passed: boolean
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="card-surface rounded-card focus-visible:ring-ring/50 flex min-h-[66px] min-w-0 flex-1 items-center gap-[14px] px-[20px] py-[10px] text-left outline-none focus-visible:ring-[3px]"
    >
      <TaskDisc icon={icon} className="size-[42px] [&_svg]:size-[22px]" />
      <span className="min-w-0 flex-1 text-[19px] leading-tight font-semibold tracking-[-0.02em]">
        {title}
        {passed && (
          <span className="text-muted-foreground block pt-[3px] text-[16px] font-normal tracking-normal">
            Plus tard
          </span>
        )}
      </span>
      {count > 1 && <TaskCount count={count} />}
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-[20px] shrink-0"
      />
    </button>
  )
}
