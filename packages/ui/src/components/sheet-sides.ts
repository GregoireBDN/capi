/**
 * `SheetContent side="center"` (#394): a modal in the middle of the page,
 * built like a dialog (`DialogContent`), as tall as its content up to the
 * window's; its own content scrolls.
 */
export const CENTER_PANEL = [
  'data-[side=center]:top-1/2 data-[side=center]:left-1/2',
  'data-[side=center]:-translate-x-1/2 data-[side=center]:-translate-y-1/2',
  'data-[side=center]:w-[calc(100%-2rem)] data-[side=center]:sm:max-w-md',
  'data-[side=center]:max-h-[min(44rem,calc(100svh-2rem))]',
  'data-[side=center]:gap-0 data-[side=center]:overflow-y-auto',
  'data-[side=center]:rounded-sheet',
].join(' ')

/**
 * `SheetContent side="page"`: the whole window, opaque, over a panel already
 * open too. For one page only, « Un retour » (the owner, 2026-12-31: a panel
 * over a panel « fait bizarre »); everything else is a half panel (#1308).
 * It plays no animation: its opener moves the screen into it.
 */
export const WHOLE_PAGE = [
  'data-[side=page]:inset-x-0 data-[side=page]:top-0 data-[side=page]:bottom-(--keyboard-inset,0px)',
  'data-[side=page]:gap-0 data-[side=page]:bg-(--panel) data-[side=page]:outline-none',
  'data-[side=page]:pt-[env(safe-area-inset-top)] data-[side=page]:pr-[env(safe-area-inset-right)] data-[side=page]:pl-[env(safe-area-inset-left)]',
  'data-[side=page]:animate-none! data-[side=page]:shadow-none data-[side=page]:backdrop-blur-none',
].join(' ')

/** How a sheet of this side makes room for the on-screen keyboard. */
export const keyboardRoom = (side: string) => {
  if (side === 'editor') return 'editor'
  return side === 'bottom' || side === 'page' ? 'sheet' : null
}
