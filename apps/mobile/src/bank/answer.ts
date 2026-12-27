/**
 * What the bank answered, read from the address the browser sheet came back
 * with (`capi://import/bank?state=…&code=…`). Read by hand: the iPhone's
 * engine has no `URL.searchParams`, and a code made of digits stays text.
 * Without a code the user refused at the bank.
 */
export function bankAnswer(
  url: string,
): { state: string; code: string | null } | null {
  const query = url.split('#')[0].split('?')[1] ?? ''
  const read = (name: string): string | null => {
    const part = query.split('&').find((pair) => pair.startsWith(`${name}=`))
    if (!part) return null
    try {
      return decodeURIComponent(part.slice(name.length + 1).replace(/\+/g, ' '))
    } catch {
      return null
    }
  }
  const state = read('state')
  return state ? { state, code: read('code') || null } : null
}
