import { moduleOfTodoKind, type ModuleStates } from '@capi/shared/modules'
import type { Todo } from './todos'

/**
 * The to-dos the owner sees (ADR 0013 § 5, #984): those of a module they
 * switched off (`todoKinds` in the registry) leave the list, its count and
 * its reminders; the core's stay.
 */
export function todosShown(todos: Todo[], modules: ModuleStates): Todo[] {
  return todos.filter((todo) => {
    const module = moduleOfTodoKind(todo.kind)
    return !module || modules[module]
  })
}
