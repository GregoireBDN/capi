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
// How to test (#644): the index gives each preview the « À tester » steps of
// its pull request body (`steps`, plain text, read by preview.sh); a card
// with steps links to /tester/<n>, one numbered step per line, the expected
// result apart, a path opened on the preview, and « ✓ Fusionner » at the end
// when the pull request waits for review.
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

const validPath = (value) =>
  typeof value === 'string' && /^\/[A-Za-z0-9/_.~?=&%-]{0,100}$/.test(value)

/**
 * The test steps of a preview, checked again: at most 8, plain text of 200
 * characters, an optional path on the preview. Each is split at its first
 * « → » into what to do and what to see.
 */
export function testSteps(preview) {
  if (!Array.isArray(preview.steps)) return []
  return preview.steps
    .filter((step) => step && typeof step.text === 'string' && step.text.trim())
    .slice(0, 8)
    .map((step) => {
      const text = step.text.replace(/\s+/g, ' ').trim().slice(0, 200)
      const cut = text.indexOf('→')
      return {
        action: (cut >= 0 ? text.slice(0, cut) : text).trim(),
        expect: cut >= 0 ? text.slice(cut + 1).trim() : '',
        path: validPath(step.path) ? step.path : '',
      }
    })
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

/** The card's link to its test page, when its pull request says how to test. */
function steps(preview) {
  const count = testSteps(preview).length
  if (!count) return ''
  return `<a class="test-link" href="/tester/${preview.number}"><span>🧪 Comment tester</span><span class="count">${count} étape${count > 1 ? 's' : ''} ›</span></a>`
}

const STATE_LABELS = {
  up: 'En ligne',
  starting: 'Démarrage',
  failed: 'En échec',
}

function card(preview, request, { confirmReset, confirmMerge, mergeEnabled }) {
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
      <span class="state ${escape(preview.state)}" title="${escape(STATE_LABELS[preview.state] ?? '')}"></span>
      <a class="num" href="${escape(preview.pullUrl)}">#${n}</a>
      <h2 class="title">${escape(preview.title)}</h2>
      ${preview.visual ? '<span class="chip">visuel</span>' : ''}
    </header>
    ${steps(preview)}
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

/** /tester/<n>: the steps of one preview, big and numbered, for the phone. */
export async function renderTestPage(n) {
  const index = await readIndex()
  const preview = validNumber(n)
    ? index.previews.find((p) => String(p.number) === n)
    : undefined
  if (!preview) return null
  const list = testSteps(preview)
  const base = String(preview.url).replace(/\/$/, '')
  const items = list.map(
    (step, i) => `
    <li class="step">
      <span class="step-num">${i + 1}</span>
      <div class="step-body">
        <p class="step-do">${escape(step.action)}</p>
        ${step.expect ? `<p class="step-see">✓ ${escape(step.expect)}</p>` : ''}
      </div>
      ${step.path ? `<a class="step-go" href="${escape(base + step.path)}" aria-label="Ouvrir ${escape(step.path)} sur l'aperçu">↗</a>` : ''}
    </li>`,
  )
  const canMerge =
    preview.review &&
    preview.state === 'up' &&
    preview.sha &&
    index.mergeToken?.enabled === true
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<title>Tester #${preview.number} · Aperçus</title>
<link rel="stylesheet" href="/panel.css">
</head>
<body>
<main>
  <nav class="top">
    <a class="back" href="/#pr-${preview.number}" aria-label="Aperçus">‹</a>
    <h1>🧪 Tester <a class="num" href="${escape(preview.pullUrl)}">#${preview.number}</a></h1>
  </nav>
  <p class="test-title">${escape(preview.title)}</p>
  ${
    items.length
      ? `<ol class="steps">${items.join('')}</ol>`
      : '<p class="empty">Pas d\'étapes dans la pull request.</p>'
  }
  <div class="btns">
    <a class="btn" href="${escape(preview.url)}">Ouvrir l'aperçu</a>
    ${canMerge ? `<a class="btn ok" href="/?merge=${preview.number}#pr-${preview.number}">✓ Fusionner</a>` : ''}
  </div>
</main>
</body>
</html>`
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
${busy ? '<meta http-equiv="refresh" content="5">' : ''}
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
  ${cards.length ? cards.join('') : `<p class="empty">${all ? 'Aucun aperçu en ligne.' : 'Aucun aperçu visuel en ligne.'}</p>`}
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
    const tester = /^\/tester\/([^/]+)$/.exec(url.pathname)
    if (req.method === 'GET' && tester) {
      const page = await renderTestPage(tester[1])
      return page
        ? send(res, 200, page)
        : send(res, 404, 'Not found', 'text/plain')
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
