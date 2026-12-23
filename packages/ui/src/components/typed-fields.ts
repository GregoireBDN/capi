/**
 * What was typed in a panel and not saved yet (#1308): the DOM part of
 * `useUnsavedGuard`, kept apart from React so it can be tested.
 */

/** Input types that hold no typed text (a search only filters what is shown). */
const NOT_TYPED = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'search',
  'submit',
])

type Field = HTMLInputElement | HTMLTextAreaElement

/** A field with `data-saves-itself` is saved as one leaves it: never lost. */
function typedField(target: EventTarget | null): Field | null {
  if (target instanceof HTMLElement && 'savesItself' in target.dataset)
    return null
  if (target instanceof HTMLTextAreaElement) return target
  if (!(target instanceof HTMLInputElement)) return null
  return NOT_TYPED.has(target.type) ? null : target
}

/** A stepped editor keeps what its earlier steps hold, off the screen. */
function isStepped(panel: HTMLElement): boolean {
  return panel.querySelector('[data-slot=sheet-steps]') !== null
}

/**
 * Whether fields no longer shown still count: the steps of an editor, or a
 * form whose place a page takes for a while (`data-keeps-fields`).
 */
function keepsFields(panel: HTMLElement): boolean {
  return isStepped(panel) || panel.querySelector('[data-keeps-fields]') !== null
}

/**
 * Follows the fields of `panel`. `unsaved()` says whether one holds something
 * else than when it was entered; submitting a form counts as saving it,
 * except in a stepped editor, where it only goes to the next step.
 */
export function followTypedFields(panel: HTMLElement) {
  /** Each field's text when it was entered, then its last typed one. */
  const fields = new Map<Field, { before: string; last: string }>()
  const onFocusIn = (event: FocusEvent) => {
    const field = typedField(event.target)
    if (field && !fields.has(field))
      fields.set(field, { before: field.value, last: field.value })
  }
  const onInput = (event: Event) => {
    const field = typedField(event.target)
    if (!field) return
    const known = fields.get(field) ?? { before: '', last: '' }
    fields.set(field, { ...known, last: field.value })
  }
  const onSubmit = () => {
    if (!isStepped(panel)) fields.clear()
  }
  panel.addEventListener('focusin', onFocusIn)
  panel.addEventListener('input', onInput)
  panel.addEventListener('submit', onSubmit)
  return {
    unsaved(): boolean {
      const kept = keepsFields(panel)
      return [...fields].some(([field, { before, last }]) => {
        // Only what was typed counts: a value the app itself set (a default
        // after a choice, a form emptied once saved) is not lost by closing.
        if (last === before) return false
        if (field.isConnected) return field.value !== before
        return kept
      })
    },
    stop() {
      panel.removeEventListener('focusin', onFocusIn)
      panel.removeEventListener('input', onInput)
      panel.removeEventListener('submit', onSubmit)
    },
  }
}
