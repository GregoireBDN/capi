/**
 * The one close control of every panel (#891, the owner's « A · Givré »):
 * an exact 40px raised disc in the card's colour, the ✕ (or ‹ for a step
 * back) in the text colour, at the top left of the panel, its title centred
 * beside it. `SheetBar` and the corner ✕ of `SheetContent` / `DialogContent`
 * use it; give it to a `Button` (`variant="secondary" iconOnly`).
 */
export const PANEL_CLOSE = [
  // An exact circle: the buttons' default minimum height would make it an oval.
  'size-[40px] min-h-0 shrink-0 aspect-square rounded-full p-0 [&_svg]:size-[18px]',
  // Raised: the card's colour, its sheen and a soft shadow, like a thumb.
  'bg-card glass-well text-foreground',
  'hover:bg-card hover:text-foreground aria-expanded:bg-card',
  'active:bg-muted',
  // A 44px target around the 40px disc on touch screens.
  'relative pointer-coarse:touch-hitbox',
].join(' ')

/** Where the corner ✕ sits: where `SheetBar` puts its own. */
export const PANEL_CLOSE_CORNER = 'absolute top-2 left-3 z-10'
