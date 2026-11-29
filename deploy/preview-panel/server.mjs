// Settings panel of the pull request previews (#608, docs/runbooks/previews.md).
//
// A page per server, https://capi-previews.gbodin.cloud (tailnet only): one card
// per running preview with its look (staging or production), the demo sign-in
// and a « fresh demo data » button. Plain HTML forms, no script in the page.
//
// It holds no power of its own on purpose: it reads the index preview.sh
// writes (/data/public/index.json) and writes what the owner asks to
// /data/requests/pr-<n>.json, nothing else. preview.sh (as `deploy`, started
// by the capi-previews-apply.path unit) checks each request against its own
// allow-list and applies it. No Docker socket, secret or database here.
//
// Merge (#630): the card of a pull request waiting for the owner (`review` in
// the index) has « ✓ Fusionner », which confirms the tested commit and writes
// `merge: { id, sha, client }` to the same request file (`client` is the
// tailnet address of the device, from X-Forwarded-For, believed only when the
// connection comes from the proxy, PANEL_TRUSTED_PROXY). preview.sh checks
// with `tailscale whois` that it is the owner's and asks GitHub; its answer
// comes back in the index. « ✎ Corriger » is a plain link to the pull
// request's Claude thread, or to the pull request. Still no token here.
//
// Node's standard library only: nothing to install, run read-only by
// deploy/preview-panel/compose.yml.
import { randomBytes } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { BlockList, isIPv6 } from 'node:net'
import { join } from 'node:path'

const PUBLIC_DIR = process.env.PANEL_PUBLIC_DIR ?? '/data/public'
const REQUESTS_DIR = process.env.PANEL_REQUESTS_DIR ?? '/data/requests'
const CSS_FILE =
  process.env.PANEL_CSS_FILE ?? new URL('./panel.css', import.meta.url).pathname
const ORIGIN = process.env.PANEL_ORIGIN ?? 'https://capi-previews.gbodin.cloud'
const PORT = Number(process.env.PANEL_PORT ?? 8080)
const MAX_BODY = 1024
// The only link « Corriger » may open besides the pull request (generic:
// PANEL_THREAD_LINK_PATTERN, the same as preview.sh's).
const THREAD_LINK = new RegExp(
  process.env.PANEL_THREAD_LINK_PATTERN ??
    '^https://claude\\.ai/code/project/[A-Za-z0-9_]+\\?thread=[A-Za-z0-9_]+$',
)

const TAILNET = new BlockList()
TAILNET.addSubnet('100.64.0.0', 10, 'ipv4')
TAILNET.addSubnet('fd7a:115c:a1e0::', 48, 'ipv6')

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
}

const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  )

const validNumber = (value) => /^[1-9][0-9]{0,5}$/.test(value)
const validSha = (value) =>
  typeof value === 'string' && /^[0-9a-f]{40}$/.test(value)
const validId = (value) =>
  typeof value === 'string' && /^[0-9a-z]{1,32}$/.test(value)
const plainAddress = (value) => String(value ?? '').replace(/^::ffff:/, '')

export function isTailnet(address) {
  try {
    return TAILNET.check(address, isIPv6(address) ? 'ipv6' : 'ipv4')
  } catch {
    return false
  }
}

/**
 * The tailnet address of the device behind the request: the last
 * X-Forwarded-For entry, the one the proxy added, believed only when the
 * connection comes from the proxy itself. `null` otherwise (preview.sh then
 * refuses the merge).
 */
export async function clientAddress(req) {
  const proxy = process.env.PANEL_TRUSTED_PROXY ?? 'caddy'
  let proxies
  try {
    proxies = (await lookup(proxy, { all: true })).map((a) =>
      plainAddress(a.address),
    )
  } catch {
    return null
  }
  if (!proxies.includes(plainAddress(req.socket.remoteAddress))) return null
  const forwarded = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  const last = plainAddress(forwarded.at(-1))
  return last && isTailnet(last) ? last : null
}

/** The link of « Corriger »: the pull request's Claude thread, or the pull request. */
export function fixLink(preview) {
  return typeof preview.threadUrl === 'string' &&
    THREAD_LINK.test(preview.threadUrl)
    ? preview.threadUrl
    : preview.pullUrl
}

export async function readIndex() {
  try {
    const index = JSON.parse(
      await readFile(join(PUBLIC_DIR, 'index.json'), 'utf8'),
    )
    return Array.isArray(index.previews) ? index : { previews: [], visual: [] }
  } catch {
    return { previews: [], visual: [] }
  }
}

export async function readRequest(n) {
  try {
    const request = JSON.parse(
      await readFile(join(REQUESTS_DIR, `pr-${n}.json`), 'utf8'),
    )
    return request && typeof request === 'object' && !Array.isArray(request)
      ? request
      : {}
  } catch {
    return {}
  }
}

/**
 * The request for pull request `n` after one form post, or `null` when the
 * form holds nothing the panel offers. Only the allow-listed settings are
 * kept, whatever the file held before.
 */
export function nextRequest(current, form, { preview, client } = {}) {
  const next = {}
  if (current.look === 'staging' || current.look === 'production')
    next.look = current.look
  if (typeof current.autoSignIn === 'boolean')
    next.autoSignIn = current.autoSignIn
  if (
    typeof current.reset === 'string' &&
    /^[0-9a-z]{1,32}$/.test(current.reset)
  ) {
    next.reset = current.reset
  }
  // A merge asked before is kept, so a setting changed meanwhile can't lose it.
  const merge = current.merge
  if (
    merge &&
    typeof merge === 'object' &&
    validId(merge.id) &&
    validSha(merge.sha) &&
    (merge.client === null || isTailnet(String(merge.client)))
  ) {
    next.merge = { id: merge.id, sha: merge.sha, client: merge.client }
  }
  const look = form.get('look')
  const auto = form.get('autoSignIn')
  let changed = false
  if (look === 'staging' || look === 'production') {
    next.look = look
    changed = true
  }
  if (auto === 'on' || auto === 'off') {
    next.autoSignIn = auto === 'on'
    changed = true
  }
  if (form.get('reset') === 'confirm') {
    next.reset = randomBytes(6).toString('hex')
    changed = true
  }
  // Only the commit the preview runs, of a pull request waiting for review.
  const sha = form.get('merge')
  if (sha !== null) {
    if (!preview?.review || !validSha(sha) || sha !== preview.sha) return null
    next.merge = {
      id: randomBytes(6).toString('hex'),
      sha,
      client: client ?? null,
    }
    changed = true
  }
  return changed ? next : null
}

async function writeRequest(n, request) {
  const file = join(REQUESTS_DIR, `pr-${n}.json`)
  const tmp = join(
    REQUESTS_DIR,
    `.pr-${n}.${randomBytes(4).toString('hex')}.tmp`,
  )
  await writeFile(tmp, JSON.stringify(request), { mode: 0o640 })
  await rename(tmp, file)
}

/** A merge asked that preview.sh has not answered yet. */
function mergePending(preview, request) {
  return (
    (request.merge?.id !== undefined &&
      request.merge.id !== preview.merge?.id) ||
    preview.merge?.outcome === 'sending'
  )
}

/** What the owner asked that preview.sh has not applied yet. */
function pending(preview, request) {
  return (
    mergePending(preview, request) ||
    (request.look !== undefined && request.look !== preview.look) ||
    (request.autoSignIn !== undefined &&
      request.autoSignIn !== preview.autoSignIn) ||
    (request.reset !== undefined && request.reset !== preview.reset)
  )
}

// Few words, an icon and a colour each (the owner reads them on the phone).
const MERGE_STATES = {
  sending: ['wait', '… Envoi'],
  asked: ['ok', '✓ Demandée'],
  merged: ['ok', '✓ Fusionnée'],
  'new-commit': ['warn', '↻ Nouvelle version'],
  refused: ['bad', '✕ Refusée'],
  'no-token': ['bad', '🔑 Jeton'],
  failed: ['bad', '⚠ GitHub'],
}
const pill = ([tone, text]) =>
  `<span class="pill ${tone}">${escape(text)}</span>`

/** The review block of a card: Fusionner (or its confirmation) and Corriger. */
function review(preview, request, { confirmMerge, mergeEnabled }) {
  if (!preview.review || preview.state !== 'up') return ''
  const n = preview.number
  const fix = `<a class="btn ghost" href="${escape(fixLink(preview))}">✎ Corriger</a>`
  if (confirmMerge && preview.sha && mergeEnabled) {
    // The confirmation is the tested commit on the button itself.
    return `<form method="post" action="/pr/${n}" class="btns">
      <a class="btn ghost" href="/#pr-${n}">Annuler</a><button name="merge" value="${escape(preview.sha)}" class="btn ok"><span>✓ <code>${escape(preview.sha.slice(0, 7))}</code></span></button>
    </form>`
  }
  const last =
    preview.merge && preview.merge.id === request.merge?.id
      ? preview.merge.outcome
      : undefined
  let slot
  if (mergePending(preview, request)) slot = pill(MERGE_STATES.sending)
  else if (last === 'asked' || last === 'merged')
    slot = pill(MERGE_STATES[last])
  else if (!mergeEnabled) slot = ''
  else if (!preview.sha) slot = pill(MERGE_STATES['new-commit'])
  else {
    // After a refusal the button stays, its outcome beside it.
    const outcome = MERGE_STATES[last]
    slot = `<a class="btn ok" href="/?merge=${n}#pr-${n}">✓ Fusionner</a>${outcome ? pill(outcome) : ''}`
  }
  return `<div class="btns">${slot}${fix}</div>`
}

function tokenNotice(token) {
  if (!token || !token.expires) return ''
  const date = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${token.expires}T00:00:00Z`))
  if (!token.enabled)
    return `<p class="notice">${pill(['bad', '🔑 Jeton expiré'])}</p>`
  return token.expiresSoon
    ? `<p class="notice">${pill(['warn', `🔑 Jeton · ${date}`])}</p>`
    : ''
}

// Each state's icon, always the same small size beside the title: its tone
// (orange = on its way, green = ready, grey = going, red = failed), its
// drawing and its name (title and label). Images take about 6 minutes.
const BUILD_MINUTES = 6
const ICONS = {
  hourglass:
    '<path d="M7 3h10M7 21h10M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9"/>',
  play: '<path d="M8 5v14l11-7z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  refresh:
    '<path d="M20 11a8 8 0 0 0-14.3-4.3L4 9M4 4v5h5M4 13a8 8 0 0 0 14.3 4.3L20 15M20 20v-5h-5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  alert: '<path d="M12 5.5v8.5M12 18.5v.5"/>',
}
const STATES = {
  building: ['wait', 'hourglass', 'Images en construction'],
  'build-failed': ['bad', 'alert', 'Échec des images'],
  starting: ['wait', 'play', 'Démarrage · ~1 min'],
  up: ['ok', 'check', 'Prêt'],
  failed: ['bad', 'alert', 'Échec'],
  removing: ['gone', 'trash', 'Suppression'],
}
const TRANSITIONS = new Set(['building', 'starting', 'removing'])

/** The icon of a preview's state; its name says the minutes left while
 * images build. */
export function stateBadge(preview, now = Date.now()) {
  if (preview.state === 'up' && preview.updating)
    return stateIcon(
      'ok busy',
      'refresh',
      'Prêt · nouvelle version en construction',
    )
  const [tone, icon, text] = STATES[preview.state] ?? STATES.starting
  if (preview.state !== 'building') return stateIcon(tone, icon, text)
  const since = Date.parse(preview.since ?? '')
  const left = Number.isNaN(since)
    ? BUILD_MINUTES
    : Math.max(1, BUILD_MINUTES - Math.floor((now - since) / 60000))
  return stateIcon(tone, icon, `${text} · ~${left} min`)
}
const stateIcon = (tone, icon, text) =>
  `<span class="badge ${tone}${TONES_BUSY.has(tone) ? ' busy' : ''}" role="img" aria-label="${escape(text)}" title="${escape(text)}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[icon]}</svg></span>`
const TONES_BUSY = new Set(['wait', 'gone'])

/** Whether the page should refresh by itself: something is on its way. */
export const inTransition = (preview) =>
  TRANSITIONS.has(preview.state) ||
  (preview.state === 'up' && preview.updating === true)

/** A preview that cannot be opened (building, starting, failed, being
 * removed): its number, title and state only. */
function waitingCard(preview) {
  const n = preview.number
  return `
  <article class="card${preview.state === 'removing' ? ' gone' : ''}" id="pr-${n}">
    <header class="card-head">
      <a class="num" href="${escape(preview.pullUrl)}">#${n}</a>
      <h2 class="title">${escape(preview.title)}</h2>
      ${stateBadge(preview)}
    </header>
  </article>`
}

function card(preview, request, { confirmReset, confirmMerge, mergeEnabled }) {
  if (preview.state !== 'up') return waitingCard(preview)
  const n = preview.number
  const look = request.look ?? preview.look
  const auto = request.autoSignIn ?? preview.autoSignIn
  const busy = pending(preview, request)
  const action = `/pr/${n}`
  const seg = (value, text) =>
    `<button name="look" value="${value}" class="seg-item${look === value ? ` on ${value}` : ''}"${
      look === value ? ' aria-pressed="true"' : ''
    }>${text}</button>`
  return `
  <article class="card" id="pr-${n}">
    <header class="card-head">
      <a class="num" href="${escape(preview.pullUrl)}">#${n}</a>
      <h2 class="title">${escape(preview.title)}</h2>
      ${stateBadge(preview)}
    </header>
    ${review(preview, request, { confirmMerge, mergeEnabled })}
    <form method="post" action="${action}" class="seg" aria-label="Apparence">
      ${seg('staging', 'Staging')}${seg('production', 'Production')}
    </form>
    <form method="post" action="${action}" class="line">
      <span>🔑 Connexion auto</span>
      <button name="autoSignIn" value="${auto ? 'off' : 'on'}" class="switch${auto ? ' on' : ''}" role="switch" aria-checked="${auto}" aria-label="Connexion automatique au compte démo"></button>
    </form>
    ${
      confirmReset
        ? `<form method="post" action="${action}" class="confirm">
      <span>Effacer et recharger les données démo ?</span>
      <div class="btns"><a class="btn ghost" href="/#pr-${n}">Annuler</a><button name="reset" value="confirm" class="btn danger">↺ Effacer</button></div>
    </form>`
        : `<div class="btns">
      <a class="btn" href="${escape(preview.url)}">Ouvrir</a>
      <a class="btn ghost" href="/?reset=${n}#pr-${n}">↺ Données neuves</a>
    </div>`
    }
    ${busy ? '<p class="toast">Application en cours…</p>' : ''}
  </article>`
}

export async function renderPage(url) {
  const index = await readIndex()
  const all = url.searchParams.has('tous')
  const confirm = url.searchParams.get('reset')
  const confirmMerge = url.searchParams.get('merge')
  const mergeEnabled = index.mergeToken?.enabled === true
  const shown = all ? index.previews : index.previews.filter((p) => p.visual)
  const others = index.previews.length - index.visual.length
  const requests = await Promise.all(shown.map((p) => readRequest(p.number)))
  const busy = shown.some((p, i) => pending(p, requests[i]))
  const moving = index.previews.some(inTransition)
  const cards = shown.map((p, i) =>
    card(p, requests[i], {
      confirmReset: confirm === String(p.number),
      confirmMerge: confirmMerge === String(p.number),
      mergeEnabled,
    }),
  )
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
${busy ? '<meta http-equiv="refresh" content="5">' : moving ? '<meta http-equiv="refresh" content="15">' : ''}
<title>Aperçus · Capi</title>
<link rel="stylesheet" href="/panel.css">
</head>
<body>
<main>
  <nav class="top">
    <a class="back" href="https://gbodin.cloud" aria-label="gbodin.cloud">‹</a>
    <h1>Aperçus</h1>
    <a class="filter" href="${all ? '/' : '/?tous'}">${all ? 'Visuels' : `Tous${others > 0 ? ` · ${others + index.visual.length}` : ''}`}</a>
  </nav>
  ${tokenNotice(index.mergeToken)}
  ${cards.length ? cards.join('') : `<p class="empty">${all ? 'Aucun aperçu.' : 'Aucun aperçu visuel.'}</p>`}
</main>
</body>
</html>`
}

async function readForm(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) return null
    chunks.push(chunk)
  }
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'))
}

function send(
  res,
  status,
  body,
  type = 'text/html; charset=utf-8',
  extra = {},
) {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type, ...extra })
  res.end(body)
}

export async function handle(req, res) {
  const url = new URL(req.url ?? '/', 'http://panel.invalid')
  try {
    if (req.method === 'GET' && url.pathname === '/') {
      return send(res, 200, await renderPage(url))
    }
    if (req.method === 'GET' && url.pathname === '/panel.css') {
      return send(res, 200, await readFile(CSS_FILE), 'text/css; charset=utf-8')
    }
    // Read by the gbodin.cloud portal's server (Homepage, on the proxy network).
    if (req.method === 'GET' && url.pathname === '/index.json') {
      return send(
        res,
        200,
        JSON.stringify(await readIndex()),
        'application/json',
      )
    }
    const match = /^\/pr\/([^/]+)$/.exec(url.pathname)
    if (req.method === 'POST' && match) {
      // Same-origin forms only: a page elsewhere in the browser can't post here.
      if (req.headers.origin !== ORIGIN)
        return send(res, 403, 'Forbidden', 'text/plain')
      const type = String(req.headers['content-type'] ?? '')
        .split(';')[0]
        .trim()
      if (type !== 'application/x-www-form-urlencoded') {
        return send(res, 415, 'Unsupported Media Type', 'text/plain')
      }
      const n = match[1]
      const index = await readIndex()
      const preview = validNumber(n)
        ? index.previews.find((p) => String(p.number) === n)
        : undefined
      if (!preview) return send(res, 404, 'Not found', 'text/plain')
      const form = await readForm(req)
      if (!form) return send(res, 413, 'Payload Too Large', 'text/plain')
      if (form.has('merge') && index.mergeToken?.enabled !== true) {
        return send(res, 409, 'Conflict', 'text/plain')
      }
      // A new commit deployed since the confirmation: back to the card, which
      // says so; nothing is asked.
      if (
        form.has('merge') &&
        validSha(form.get('merge')) &&
        preview.review &&
        form.get('merge') !== preview.sha
      ) {
        return send(res, 303, '', 'text/plain', { Location: `/#pr-${n}` })
      }
      const next = nextRequest(await readRequest(n), form, {
        preview,
        client: form.has('merge') ? await clientAddress(req) : null,
      })
      if (!next) return send(res, 400, 'Bad Request', 'text/plain')
      await writeRequest(n, next)
      return send(res, 303, '', 'text/plain', { Location: `/#pr-${n}` })
    }
    return send(res, 404, 'Not found', 'text/plain')
  } catch {
    // Paths and errors are not logged: nothing here is worth keeping.
    return send(res, 500, 'Internal Server Error', 'text/plain')
  }
}

if (
  process.argv[1] &&
  import.meta.url === new URL(`file://${process.argv[1]}`).href
) {
  createServer(handle).listen(PORT, () => {
    console.log(`preview panel on :${PORT}`)
  })
}
