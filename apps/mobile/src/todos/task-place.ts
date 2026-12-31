import type { TodoRun } from '@capi/shared/todo-run'
import type { LucideIcon } from 'lucide-react-native'
import { createContext, useContext } from 'react'

/** What every task has: its place in the run, its name, its icon. */
export interface TaskHead {
  key: string
  title: string
  icon: LucideIcon
}

export interface TaskPlace {
  task: TaskHead
  run: TodoRun
  /** Moves the page, to keep a key above the keyboard. */
  scrollTo: (y: number) => void
  /** « Plus tard »: the next of `items`, else the next task. */
  later: (items?: readonly { id: string }[]) => void
}

export const TaskPlaceContext = createContext<TaskPlace | null>(null)

export function useTaskPlace(): TaskPlace {
  const place = useContext(TaskPlaceContext)
  if (!place) throw new Error('A task is drawn outside « À faire »')
  return place
}
