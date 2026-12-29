import { router } from 'expo-router'
import { welcomeBack, welcomeOpens } from '#/lib/welcome'

/** « La suite » (#1648): what the documents added or filed still need. */
export const NEXT = '/import/next' as const

/**
 * Done with the statements: the home screen after its « Importer », which
 * read everything from there; Relevés otherwise, wherever the page was
 * opened from.
 */
export function leaveStatements(fromHome: boolean, confirmed: boolean) {
  // The welcome was left for this statement: back to it, on « Ton mois ».
  if (welcomeBack(confirmed)) {
    welcomeOpens()
    router.dismissTo('/')
    return router.push('/bienvenue')
  }
  router.dismissTo(fromHome ? '/' : '/import')
}
