import type { GlyphName } from './phosphor.gen'

/**
 * The Menu's pages in blocks (#1934, the owner's « Blocs, comme Réglages »,
 * 2027-01-01): a white icon on a solid tile, one colour a block, as Réglages
 * draws its settings (`settings-list`). The web and the phone app read the
 * same blocks; which pages show, and their order, stays each navigation's.
 */
export type MenuTone = 'pink' | 'blue' | 'violet'

interface Look {
  glyph: GlyphName
  block: MenuBlockId
}

type MenuBlockId = 'daily' | 'holdings' | 'tools'

/** Said to a screen reader; a block has no title on screen. */
const BLOCKS: Record<MenuBlockId, { label: string; tone: MenuTone }> = {
  daily: { label: 'Au quotidien', tone: 'pink' },
  holdings: { label: 'Avoirs', tone: 'blue' },
  tools: { label: 'Outils', tone: 'violet' },
}

const LOOKS = {
  // In the Menu only on a computer, where the owner sorts every page (#1475).
  '/dashboard': { glyph: 'house', block: 'daily' },
  '/budget': { glyph: 'chart-pie-slice', block: 'daily' },
  '/transactions': { glyph: 'arrows-left-right', block: 'daily' },
  '/subscriptions': { glyph: 'calendar-check', block: 'daily' },
  '/month-review': { glyph: 'notebook', block: 'daily' },
  // « Bilans » too, while the month close is off.
  '/year-review': { glyph: 'notebook', block: 'daily' },
  '/accounts': { glyph: 'bank', block: 'holdings' },
  '/reserves': { glyph: 'piggy-bank', block: 'holdings' },
  '/salary': { glyph: 'money', block: 'holdings' },
  '/owed': { glyph: 'users', block: 'holdings' },
  '/import': { glyph: 'file-arrow-up', block: 'tools' },
  '/documents': { glyph: 'folder-lock', block: 'tools' },
  '/assistants': { glyph: 'robot', block: 'tools' },
} as const satisfies Record<string, Look>

export type MenuPath = keyof typeof LOOKS

/** « À faire », alone on top while something waits. */
export const TODO_LOOK = {
  glyph: 'list-checks',
  tone: 'blue',
} as const satisfies { glyph: GlyphName; tone: MenuTone }

/** A page's icon and the colour of its block. */
export function menuLook(path: MenuPath): { glyph: GlyphName; tone: MenuTone } {
  const { glyph, block } = LOOKS[path]
  return { glyph, tone: BLOCKS[block].tone }
}

export interface MenuBlock<T> {
  label: string
  tone: MenuTone
  items: T[]
}

/**
 * The pages in blocks, their order kept: pages of one block that follow each
 * other share a card, so an order chosen on the computer is never undone.
 */
export function menuBlocks<T>(
  pages: readonly T[],
  pathOf: (page: T) => MenuPath,
): MenuBlock<T>[] {
  const blocks: MenuBlock<T>[] = []
  for (const page of pages) {
    const block = BLOCKS[LOOKS[pathOf(page)].block]
    const last = blocks.at(-1)
    if (last?.label === block.label) last.items.push(page)
    else blocks.push({ ...block, items: [page] })
  }
  return blocks
}
