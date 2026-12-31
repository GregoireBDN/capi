import type { TodoRun } from '@capi/shared/todo-run'
import type { LucideIcon } from 'lucide-react'
import { createContext, useContext } from 'react'

/** A task of « À faire », as its card and its disc draw it. */
export interface TaskHead {
  key: string
  title: string
  icon: LucideIcon
}

interface TaskPlace {
  /**
   * `phone`: one card alone under the discs (#1868). `computer`: the open
   * card of the path, the task's name on top.
   */
  look: 'phone' | 'computer'
  task: TaskHead
  run: TodoRun
  /** « Plus tard »: the next of these things, else the next task. */
  later: (items?: readonly { id: string }[]) => void
}

export const TaskPlaceContext = createContext<TaskPlace | null>(null)

export function useTaskPlace(): TaskPlace {
  const place = useContext(TaskPlaceContext)
  if (!place) throw new Error('A task is drawn inside « À faire »')
  return place
}
