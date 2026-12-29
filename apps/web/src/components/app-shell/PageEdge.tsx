/**
 * The edge of the page's panel under the folded header, on a computer: the
 * header's line above it in the chrome's colour, the rounded corner and the
 * shade under it (`globals.css`, `data-page-edge`). Nothing at rest.
 */
export function PageEdge() {
  return (
    <>
      <div aria-hidden data-page-edge="above" />
      <div aria-hidden data-page-edge="shade" />
    </>
  )
}
