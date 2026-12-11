import { createFileRoute } from '@tanstack/react-router'
import { TodoPage } from '#/components/todos/TodoPage'

/** « À faire » (#949): what is waiting, on its own screen. */
export const Route = createFileRoute('/_app/todo')({
  head: () => ({ meta: [{ title: 'À faire · Capi' }] }),
  component: TodoPage,
})
