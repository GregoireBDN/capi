import { describe, expect, it } from 'vitest'
import { SEARCH_PAGES } from '@capi/shared/search-pages'
import { ROUTES } from '#/lib/routes'
import { routeTree } from '#/routeTree.gen'

/** Every address the router knows, as its file routes spell them. */
function knownPaths(): Set<string> {
  const paths = new Set<string>()
  const walk = (route: { fullPath?: string; children?: unknown }) => {
    if (route.fullPath) paths.add(route.fullPath.replace(/\/$/, '') || '/')
    const children = route.children
    if (children && typeof children === 'object') {
      for (const child of Object.values(children)) walk(child)
    }
  }
  walk(routeTree as never)
  return paths
}

describe('the pages the search opens', () => {
  it('are all pages of the web app', () => {
    const known = knownPaths()
    const routes = new Set<string>(Object.values(ROUTES))
    for (const page of SEARCH_PAGES) {
      expect(known.has(page.path) || routes.has(page.path), page.path).toBe(
        true,
      )
    }
  })
})
