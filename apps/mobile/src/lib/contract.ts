import { useSyncExternalStore } from 'react'

/**
 * The contract with the API this app's code was written for (#1500), sent
 * with every request. The API answers 426 to one below its minimum
 * (`apps/api/src/common/http/app-contract.ts`), and the app then shows
 * « Mets à jour Capi » instead of anything else.
 *
 * Raised in the pull request where the app starts to need something an
 * older API change brought: rule in `docs/domain/mobile/builds.md`.
 */
export const APP_CONTRACT = 1

export const CONTRACT_HEADER = 'x-capi-app-contract'

/** The API's answer to an app it no longer serves. */
export const UPDATE_REQUIRED = 426

let outdated = false
const watchers = new Set<() => void>()

/** The API refused this app, or serves it again after `false`. */
export function setOutdated(next: boolean) {
  if (next === outdated) return
  outdated = next
  for (const watcher of watchers) watcher()
}

export const isOutdated = () => outdated

function watch(watcher: () => void) {
  watchers.add(watcher)
  return () => {
    watchers.delete(watcher)
  }
}

/** True once the API has answered that this app is too old. */
export const useOutdated = () =>
  useSyncExternalStore(watch, isOutdated, isOutdated)
