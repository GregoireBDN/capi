/**
 * The look of a field (#507, the owner's « B · Creusé »): a faint hollow with
 * no border (`field-fill`) while empty, raised once filled
 * (`field-filled`), the card's colour with a primary edge and glow
 * on focus, the same in the destructive colour when invalid. Shared by every
 * field of `@capi/ui` and by the pickers hand-rolled in `apps/web`, so they
 * read as one family. Box shadows only: no layout jump on focus.
 */
const fieldSurface = [
  'field-fill rounded-control border-0',
  'transition-[background-color,box-shadow] outline-none',
  'placeholder:text-muted-foreground',
  // Filled: raised (a field without placeholder gets « » from its
  // component, so `:placeholder-shown` means empty)
  'not-placeholder-shown:field-filled',
  'focus-visible:field-focus',
  'aria-invalid:field-invalid',
  'disabled:cursor-not-allowed disabled:bg-glass-fill disabled:opacity-50 disabled:shadow-none',
].join(' ')

/**
 * The same look on a button that stands for a field (a date, a category
 * picker): it is never `:placeholder-shown`, so it adds
 * `field-filled` itself once a value is chosen.
 */
const fieldButtonSurface = fieldSurface.replace(
  'not-placeholder-shown:field-filled ',
  '',
)

/**
 * The same look on a box whose control is inside it (an input group, a
 * search with a button): focus and invalid follow its text control, not
 * the buttons beside it.
 */
const fieldGroupSurface = [
  'field-fill rounded-control border-0',
  'transition-[background-color,box-shadow] outline-none',
  'has-[input:not(:placeholder-shown)]:field-filled',
  'has-[textarea:not(:placeholder-shown)]:field-filled',
  'has-[input:focus-visible]:field-focus',
  'has-[textarea:focus-visible]:field-focus',
  'has-[[aria-invalid=true]]:field-invalid',
  'has-[input:disabled]:bg-glass-fill has-[input:disabled]:opacity-50 has-[input:disabled]:shadow-none',
].join(' ')

export { fieldButtonSurface, fieldGroupSurface, fieldSurface }
