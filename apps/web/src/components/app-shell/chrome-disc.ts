/**
 * A round button of the chrome in direction E (#1088): the header's eye and
 * « ⋮ », a sub-page's « ‹ ». The card's colour and its small shadow, raised
 * off the page like a card (never a grey disc); a light tint on hover and
 * while its menu is open. 36px drawn on phones, 44px to the touch
 * (`touch-hitbox`), since the owner's « B · Compact » (#1176); 44px from md
 * up, beside the avatar. Tailwind classes, so `cn` drops the `Button`'s own
 * fill and size.
 */
export const CHROME_DISC =
  'bg-card text-foreground shadow-glass-sm touch-hitbox relative size-[36px] min-h-0 md:size-8 hover:bg-accent active:bg-accent aria-expanded:bg-accent'
