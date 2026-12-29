/**
 * The clipboard API needs a secure context; over plain HTTP (the phone on
 * the LAN in dev) the older `execCommand('copy')` on a hidden field still
 * works.
 */
export async function writeClipboard(text: string): Promise<void> {
  if (window.isSecureContext) {
    await navigator.clipboard.writeText(text)
    return
  }
  const field = document.createElement('textarea')
  field.value = text
  field.setAttribute('readonly', '')
  field.style.position = 'fixed'
  field.style.opacity = '0'
  document.body.append(field)
  try {
    field.select()
    field.setSelectionRange(0, text.length)
    if (!document.execCommand('copy')) throw new Error('copy refused')
  } finally {
    field.remove()
  }
}
