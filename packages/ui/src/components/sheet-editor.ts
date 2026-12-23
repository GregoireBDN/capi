/** `SheetContent side="editor"`: where it sits and how tall it is. */
export const EDITOR_PANEL = [
  // Side: Editor (#1308): a panel from the bottom as tall as its
  // content, at most the screen less a strip of the page
  // (`--panel-most`; a thin one on a very short phone). Steps keep that one height, so nothing jumps
  // as they change.
  'data-[side=editor]:[--panel-most:calc(var(--viewport-height,100dvh)-max(clamp(24px,100svh-600px,64px),env(safe-area-inset-top)+10px))]',
  'data-[side=editor]:inset-x-0 data-[side=editor]:bottom-(--keyboard-inset,0px)',
  'data-[side=editor]:h-auto data-[side=editor]:max-h-(--panel-most)',
  'data-[side=editor]:has-[[data-slot=sheet-step-nav]]:h-(--panel-most)',
  'data-[side=editor]:rounded-t-sheet data-[side=editor]:outline-none',
  // The keyboard covers its end: sized by its bottom and height, it
  // follows it smoothly, the dock riding up with it (#1228).
  'data-[side=editor]:data-keyboard-open:pb-0',
  'data-[side=editor]:transition-[bottom,height,max-height,padding-bottom,opacity,transform] data-[side=editor]:duration-300 data-[side=editor]:ease-[cubic-bezier(0.32,0.72,0,1)]',
  'data-[side=editor]:gap-0',
  'data-[side=editor]:pb-[env(safe-area-inset-bottom)]',
  'data-[side=editor]:pl-[env(safe-area-inset-left)]',
  'data-[side=editor]:pr-[env(safe-area-inset-right)]',

  // From the tap on a field until the keyboard is up, the end of
  // what scrolls (the sheet, or a body marked `data-sheet-scroll`)
  // gets room for a field to be brought up, unseen, the panel held at
  // its height (`--held-height`, expectKeyboard); then room for the
  // accessory bar floating over the visible area.
  'data-[side=editor]:data-keyboard-expected:not-data-keyboard-open:h-(--held-height)',
  'data-[side=editor]:data-keyboard-expected:not-data-keyboard-open:data-sheet-scroll:pb-[60svh]',
  'data-[side=editor]:data-keyboard-expected:not-data-keyboard-open:[&_[data-sheet-scroll]]:pb-[60svh]',
  'data-[side=editor]:data-keyboard-open:data-sheet-scroll:pb-[calc(var(--keyboard-accessory,0px)+var(--dock-room-typing,var(--pill-room-typing,1rem)))]',
  'data-[side=editor]:data-keyboard-open:[&_[data-sheet-scroll]]:pb-[calc(var(--keyboard-accessory,0px)+var(--dock-room-typing,var(--pill-room-typing,1rem)))]',

  // A stepped editor's bottom pill (`SheetStepNav`, #891): what
  // scrolls ends clear of it (and of a `SheetDock`, #1212).
  'has-[[data-slot=sheet-step-nav]]:not-data-keyboard-open:[&_[data-sheet-scroll]]:pb-[calc(var(--dock-room,96px)+env(safe-area-inset-bottom))]',
  'has-[[data-slot=sheet-step-nav]]:not-data-keyboard-open:data-sheet-scroll:pb-[calc(var(--dock-room,96px)+env(safe-area-inset-bottom))]',
].join(' ')
