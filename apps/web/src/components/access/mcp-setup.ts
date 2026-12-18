import { getMovedItem } from '#/lib/legacy-storage'

/**
 * The ready-to-paste setup of the local MCP server (#329): the Claude
 * Desktop config, the `claude mcp add` and `gemini mcp add` (#1056)
 * commands and a script example, filled
 * with the app's URL and the token just created (`apps/mcp/README.md`).
 * The token only lives in the strings returned here: never stored, never
 * logged.
 */

/**
 * What gets a token: Claude on this Mac (local MCP), Gemini CLI on this Mac
 * (the same local server, #1056), or a script.
 */
/** `phone`: the capture key of « À confirmer » (#1017), scope `capture`. */
export type TokenTarget = 'mac' | 'gemini' | 'script' | 'phone'

export interface McpSetup {
  /** The app origin: the web server proxies `/api/*` with the bearer token. */
  apiUrl: string
  token: string
  /** Absolute path of `apps/mcp/dist/index.js` on the owner's Mac. */
  serverPath: string
}

/** Shown in the snippets until the owner gives the real path. */
export const SERVER_PATH_PLACEHOLDER =
  '/chemin/vers/finances/apps/mcp/dist/index.js'

/** `claude_desktop_config.json`, the whole file. */
export function desktopConfig({ apiUrl, token, serverPath }: McpSetup): string {
  return JSON.stringify(
    {
      mcpServers: {
        finances: {
          command: 'node',
          args: [serverPath],
          env: { CAPI_API_URL: apiUrl, CAPI_API_TOKEN: token },
        },
      },
    },
    null,
    2,
  )
}

/** A word for a POSIX shell: as is when safe, else single-quoted. */
export function shellQuote(value: string): string {
  if (/^[\w@%+=:,./-]+$/.test(value)) return value
  return `'${value.replaceAll("'", `'\\''`)}'`
}

/** `claude mcp add` for the user scope (outside any repository). */
export function claudeCodeCommand({
  apiUrl,
  token,
  serverPath,
}: McpSetup): string {
  return [
    'claude mcp add finances --scope user',
    `  -e ${shellQuote(`CAPI_API_URL=${apiUrl}`)}`,
    `  -e ${shellQuote(`CAPI_API_TOKEN=${token}`)}`,
    `  -- node ${shellQuote(serverPath)}`,
  ].join(' \\\n')
}

/**
 * `gemini mcp add` for the user scope (#1056): Gemini CLI runs the same
 * local server as Claude (`-e` takes one `KEY=value` each).
 */
export function geminiCommand({ apiUrl, token, serverPath }: McpSetup): string {
  return [
    'gemini mcp add --scope user',
    `  -e ${shellQuote(`CAPI_API_URL=${apiUrl}`)}`,
    `  -e ${shellQuote(`CAPI_API_TOKEN=${token}`)}`,
    `  capi node ${shellQuote(serverPath)}`,
  ].join(' \\\n')
}

/** One call with the token, for a script. */
export function scriptExample({
  apiUrl,
  token,
}: Pick<McpSetup, 'apiUrl' | 'token'>): string {
  return [
    `curl -H ${shellQuote(`Authorization: Bearer ${token}`)}`,
    `  ${shellQuote(`${apiUrl}/api/accounts`)}`,
  ].join(' \\\n')
}

/**
 * Where the « Capi » shortcut sends a payment with the capture key (#1018):
 * the phrase said to Siri or the Apple Pay automation's text.
 */
export function captureUrl(apiUrl: string): string {
  return `${apiUrl}/api/capture/phone`
}

/** The « Capi » shortcut, signed for any iPhone (#1018, `apps/web/shortcuts/`). */
export const SHORTCUT_URL = '/shortcuts/Capi.shortcut'

/**
 * « Capi · capture », in the share sheet: the text of a screenshot or a
 * receipt photo, read on the iPhone (#1020). Same key and address.
 */
export const IMAGE_SHORTCUT_URL = '/shortcuts/Capi-capture.shortcut'

/**
 * One payment sent with a capture key, as the shortcut does when Siri
 * hears « 8 € café » (#1018).
 */
export function captureExample({
  apiUrl,
  token,
}: Pick<McpSetup, 'apiUrl' | 'token'>): string {
  const body = JSON.stringify({ text: '8 € café', source: 'dictation' })
  return [
    `curl -X POST -H ${shellQuote(`Authorization: Bearer ${token}`)}`,
    `  -H 'Content-Type: application/json'`,
    `  -d ${shellQuote(body)}`,
    `  ${shellQuote(captureUrl(apiUrl))}`,
  ].join(' \\\n')
}

/** Where the MCP server is on this device, remembered once typed. */
const SERVER_PATH_KEY = 'capi.mcp-server-path'

export function loadServerPath(): string {
  try {
    return getMovedItem(SERVER_PATH_KEY, 'finances.mcp-server-path') ?? ''
  } catch {
    return ''
  }
}

export function saveServerPath(path: string): void {
  try {
    if (path) localStorage.setItem(SERVER_PATH_KEY, path)
    else localStorage.removeItem(SERVER_PATH_KEY)
  } catch {
    // Private window or blocked storage: the path is typed again next time.
  }
}

/**
 * A name for a new token that no active one has: « Claude sur Mac », then
 * « Claude sur Mac 2 »…
 */
export function uniqueName(base: string, taken: readonly string[]): string {
  const names = new Set(taken.map((name) => name.trim().toLowerCase()))
  if (!names.has(base.toLowerCase())) return base
  for (let n = 2; ; n++) {
    const name = `${base} ${n}`
    if (!names.has(name.toLowerCase())) return name
  }
}
