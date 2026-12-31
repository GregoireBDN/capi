import { stepBeside, stepNow, stepStates } from '@capi/shared/todo-run'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { FadeInRight } from 'react-native-reanimated'
import { haptic } from '#/lib/haptics'
import { AllDone } from './AllDone'
import { StepStrip } from './StepStrip'
import { TaskPlaceContext } from './task-place'
import type { Task } from './tasks-of'
import { useTodoRun } from './use-todo-run'

/** A swipe is this long. */
const SWIPE = 60
/** From the screen's edge, it is the phone's way back. */
const EDGE = 28

/**
 * « À faire » (#1868): the tasks as a row of discs, one card under it. A
 * task done shows the next one by itself; « Plus tard » passes it; a tap on
 * a disc or a swipe goes to any other. The web's `PhoneTasks`.
 */
export function Steps({
  tasks,
  scrollTo,
}: {
  tasks: readonly Task[]
  scrollTo: (y: number) => void
}) {
  const open = tasks.map(({ key }) => key)
  const { run, goTo, pass } = useTodoRun(open)
  const now = stepNow(run, open)
  const task = tasks.find(({ key }) => key === now)
  if (!task) return <AllDone left={tasks} onGo={goTo} />
  const steps = stepStates(run, open).map(({ key, state }) => {
    const known = tasks.find((one) => one.key === key)
    return { key, state, title: known?.title, icon: known?.icon }
  })
  const swipe = (by: 1 | -1) => {
    const beside = stepBeside(run, open, by)
    if (!beside) return
    haptic.choice()
    goTo(beside)
  }
  return (
    <View style={{ gap: 16 }}>
      {steps.length > 1 && <StepStrip steps={steps} onGo={goTo} />}
      <Swiped onSwipe={swipe}>
        <Animated.View key={task.key} entering={FadeInRight.duration(200)}>
          <TaskPlaceContext
            value={{
              task,
              run,
              scrollTo,
              later: (items) => pass(task.key, items),
            }}
          >
            {task.body}
          </TaskPlaceContext>
        </Animated.View>
      </Swiped>
    </View>
  )
}

function Swiped({
  onSwipe,
  children,
}: {
  onSwipe: (by: 1 | -1) => void
  children: ReactNode
}) {
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .hitSlop({ left: -EDGE })
    .activeOffsetX([-24, 24])
    .failOffsetY([-16, 16])
    .onEnd(({ translationX }) => {
      if (Math.abs(translationX) >= SWIPE) onSwipe(translationX < 0 ? 1 : -1)
    })
  return (
    <GestureDetector gesture={swipe}>
      <View collapsable={false}>{children}</View>
    </GestureDetector>
  )
}
