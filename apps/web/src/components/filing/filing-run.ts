import type { FilingChoice } from '@capi/shared/document-filing'
import { useSyncExternalStore } from 'react'

/** A document added to Capi, not filed yet. */
export interface Added {
  key: string
  file: File
}

/**
 * The documents being filed (#1647), kept outside the pages: left halfway,
 * « À faire » and Relevés come back to the same one with what was said of
 * the others. In this tab only, and never sent before « Terminer ».
 */
interface FilingRun {
  documents: readonly Added[]
  /** `list`: « Documents importés »; then « Ranger ». */
  stage: 'list' | 'filing'
  /** The document shown in « Ranger ». */
  at: number
  /** What was said of each, by its key. */
  choices: Readonly<Record<string, FilingChoice>>
  /** The account they were added to, if one was chosen. */
  picked: string | null
  /** When the last one came. */
  cameAt: number
}

const EMPTY: FilingRun = {
  documents: [],
  stage: 'list',
  at: 0,
  choices: {},
  picked: null,
  cameAt: 0,
}

let run = EMPTY

const keyed = new WeakMap<File, string>()
let keys = 0
/**
 * A file with the key it has as long as this tab holds it: what Capi read of
 * it in the assistant (#1676) is not read again in « Ranger ».
 */
export function addedOf(file: File): Added {
  const key = keyed.get(file) ?? String((keys += 1))
  keyed.set(file, key)
  return { key, file }
}

const listeners = new Set<() => void>()

function set(change: Partial<FilingRun>) {
  run = { ...run, ...change }
  listeners.forEach((listener) => listener())
}

export const useFilingRun = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => run,
    () => EMPTY,
  )

const same = (a: File, b: File) =>
  a.name === b.name && a.size === b.size && a.lastModified === b.lastModified

/**
 * Adds documents to those waiting, each once. One alone has no list to go
 * through: it is filed at once. Answers where they are.
 */
export function addDocuments(
  files: readonly File[],
  picked: string | null = run.picked,
): FilingRun['stage'] {
  const documents = [...run.documents]
  for (const file of files) {
    if (documents.some((each) => same(each.file, file))) continue
    documents.push(addedOf(file))
  }
  const stage = documents.length > 1 ? 'list' : 'filing'
  set({ documents, picked, stage, at: 0, cameAt: Date.now() })
  return stage
}

/** Filed, or removed. Nothing is kept of an empty list. */
export function dropDocument(key: string) {
  const documents = run.documents.filter((each) => each.key !== key)
  if (documents.length === 0) return dropDocuments()
  set({ documents, at: Math.min(run.at, documents.length - 1) })
}

export const dropDocuments = () => set(EMPTY)

export const showDocument = (at: number) => set({ stage: 'filing', at })

export const sayOf = (key: string, choice: FilingChoice) =>
  set({ choices: { ...run.choices, [key]: choice } })
