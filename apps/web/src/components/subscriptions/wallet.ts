/**
 * A section band's fill (#1218): its colour, darker towards the bottom
 * right, so the white text keeps its contrast on every section's colour.
 */
export function walletFill(color: string): string {
  return `linear-gradient(135deg, color-mix(in oklab, ${color} 92%, black), color-mix(in oklab, ${color} 68%, black))`
}
