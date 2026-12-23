/** Where the session is kept between two launches: the phone's Keychain. */
export interface JarStore {
  read: () => string | null
  write: (value: string) => void
}

interface Cookie {
  value: string
  /** Milliseconds; null lasts until the sign-out. */
  until: number | null
}

export interface CookieJar {
  /** The `Cookie` header of a request, empty without a session. */
  header: () => string
  /** Changes at each `clear`: names the session a request was sent under. */
  session: () => number
  /**
   * Keeps an answer's `Set-Cookie`, unless the session it was asked under is
   * over: a late answer never signs back in.
   */
  keep: (setCookie: string | null, session: number) => void
  clear: () => void
}

/**
 * The cookies of one answer: iOS joins them by commas, which an `Expires`
 * date also holds. Only a comma before `name=` starts a new one.
 */
const split = (header: string) => header.split(/,(?=\s*[^\s;,=]+=)/)

function parse(line: string, now: number) {
  const [pair, ...rest] = line.split(';').map((part) => part.trim())
  const at = pair.indexOf('=')
  const attributes = new Map(
    rest.map((part) => {
      const [name, ...value] = part.split('=')
      return [name.toLowerCase(), value.join('=')]
    }),
  )
  const seconds = attributes.get('max-age')
  const date = attributes.get('expires')
  let until: number | null = null
  if (seconds !== undefined) until = now + Number(seconds) * 1000
  else if (date !== undefined) until = Date.parse(date)
  return {
    name: pair.slice(0, at),
    value: pair.slice(at + 1),
    until,
    path: attributes.get('path') ?? '/',
  }
}

function restored(text: string | null): Map<string, Cookie> {
  try {
    return new Map(Object.entries(JSON.parse(text || '{}')))
  } catch {
    return new Map()
  }
}

/**
 * The API's session cookies, held by the app instead of the system: iOS
 * writes its own cookies in a plain file that a backup copies, the Keychain
 * neither. Only one server is ever asked, so a cookie has no domain here.
 */
export function createCookieJar(
  store: JarStore,
  clock: () => number = Date.now,
): CookieJar {
  const cookies = restored(store.read())
  let session = 0
  const save = () => store.write(JSON.stringify(Object.fromEntries(cookies)))
  const alive = ({ until }: Cookie) => until === null || until > clock()
  return {
    header: () =>
      [...cookies]
        .filter(([, cookie]) => alive(cookie))
        .map(([name, { value }]) => `${name}=${value}`)
        .join('; '),
    session: () => session,
    keep(setCookie, askedUnder) {
      if (!setCookie || askedUnder !== session) return
      for (const line of split(setCookie)) {
        const { name, path, ...cookie } = parse(line, clock())
        // The API also clears an old cookie of the same name on another path.
        if (!name || path !== '/') continue
        if (alive(cookie)) cookies.set(name, cookie)
        else cookies.delete(name)
      }
      save()
    },
    clear() {
      session += 1
      cookies.clear()
      save()
    },
  }
}
