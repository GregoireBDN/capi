import type { ReactNode } from 'react'
import { moduleOff } from '#/lib/pages'
import { useModules } from '#/lib/queries'
import { ToCome } from './ToCome'

/**
 * A built page of a module: switched off, its address says « Module coupé »
 * and reads nothing, like a page not built yet.
 */
export function Gated({
  path,
  children,
}: {
  /** The page's address, the web app's own: « /subscriptions ». */
  path: string
  children: ReactNode
}) {
  return moduleOff(path, useModules()) ? <ToCome path={path} /> : children
}
