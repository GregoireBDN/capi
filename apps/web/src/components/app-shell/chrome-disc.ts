/**
 * A round button of the chrome in direction E (#1088): the header's eye and
 * « ⋮ », a sub-page's « ‹ ». The card's colour and its small shadow, raised
 * off the page like a card (never a grey disc); a light tint on hover and
 * while its menu is open. Tailwind classes, so `cn` drops the `Button`'s
 * own fill.
 */
export const CHROME_DISC =
  'bg-card text-foreground shadow-glass-sm hover:bg-accent active:bg-accent aria-expanded:bg-accent'
