import { createContext, useContext, useLayoutEffect } from 'react'

/**
 * The round keys of every panel's top (#891, the owner's « A · Givré »): an
 * exact 40px raised disc in the card's colour, its icon in the text colour. ‹
 * at the top left, ✕ at the top right, the title between them (#1707,
 * `panel-keys.tsx`). The corner ✕ of `SheetContent` / `DialogContent` uses it
 * too; give it to a `Button` (`variant="secondary" iconOnly`).
 */
export const PANEL_CLOSE = [
  // An exact circle: the buttons' default minimum height would make it an oval.
  'size-[40px] min-h-0 shrink-0 aspect-square rounded-full p-0 [&_svg]:size-[18px]',
  // Raised: the card's colour, its sheen and a soft shadow, like a thumb.
  'bg-card raised-surface text-foreground',
  'hover:bg-card hover:text-foreground aria-expanded:bg-card',
  'active:bg-muted',
  // A 44px target around the 40px disc on touch screens.
  'relative pointer-coarse:touch-hitbox',
].join(' ')

/** Where the corner ✕ sits: where `SheetBar` puts its own. */
export const PANEL_CLOSE_CORNER = 'absolute top-4 right-4 z-10'

/**
 * Above a panel's first row, ‹ and ✕: under the grabber on a phone, as far
 * from the top as from the sides on a computer. For a body without a
 * `SheetBar` (a money card).
 */
export const PANEL_FIRST_ROW = 'pt-4 group-data-grabbed/sheet:pt-[33px]'

/**
 * Whether a panel holds a `SheetBar`: then its own corner ✕ is not drawn at
 * all (not merely hidden), so the panel has one « Fermer » for assistive
 * technologies and tests as well. `SheetContent` / `DialogContent` provide
 * it; `SheetBar` registers itself.
 */
export const PanelBarContext = createContext<
  ((present: boolean) => void) | null
>(null)

/** In a `SheetBar`: tells its panel it has one while mounted. */
export function useRegisterPanelBar() {
  const register = useContext(PanelBarContext)
  useLayoutEffect(() => {
    if (!register) return
    register(true)
    return () => register(false)
  }, [register])
}

/**
 * Whether the panel comes from the bottom, closed by its grabber (#1165): its
 * `SheetBar` then has no ✕ and more room at the top for the grabber.
 */
export const SheetGrabbedContext = createContext(false)
