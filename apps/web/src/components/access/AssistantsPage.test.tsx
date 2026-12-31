import { SKILL_VERSION } from '@capi/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  AccessTokenDto,
  ModuleStateDto,
  OAuthGrantDto,
} from '#/api/types.gen'
import { ModulesProvider } from '#/lib/modules'
import { AssistantsPage } from './AssistantsPage'
import { ScriptKeys } from './ScriptKeys'

const api = vi.hoisted(() => ({
  accessTokensControllerList: vi.fn(),
  accessTokensControllerAudit: vi.fn(),
  accessTokensControllerCreate: vi.fn(),
  accessTokensControllerRename: vi.fn(),
  accessTokensControllerRevoke: vi.fn(),
  oAuthConsentControllerGrants: vi.fn(),
  oAuthConsentControllerAudit: vi.fn(),
  oAuthConsentControllerRevokeGrant: vi.fn(),
  oAuthControllerMetadata: vi.fn(),
  authControllerLogin: vi.fn(),
  passkeysControllerList: vi.fn(),
  assistantJournalControllerList: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)

vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<object>()),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))

/** Synthetic tokens and grant only. */
const TOKEN: AccessTokenDto = {
  id: '30000000-0000-4000-8000-000000000001',
  name: 'Claude sur Mac',
  tokenPrefix: 'fin_pat_AbCd',
  scope: 'write',
  createdAt: '2026-10-01T08:00:00.000Z',
  expiresAt: '2099-01-01T08:00:00.000Z',
  lastUsedAt: null,
  expired: false,
  skillVersion: null,
}
const GRANT: OAuthGrantDto = {
  id: '40000000-0000-4000-8000-000000000001',
  clientName: 'Claude',
  redirectHost: 'claude.ai',
  scope: 'read',
  createdAt: '2026-11-01T08:00:00.000Z',
  // Relative to today: a fixed date reads « le 14 nov. » once a month old.
  lastUsedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  expiresAt: '2099-01-30T08:00:00.000Z',
  skillVersion: null,
}
const PLAIN_TOKEN = `fin_pat_${'Z'.repeat(43)}`

const ok = <T,>(data: T, status = 200) =>
  Promise.resolve({ data, response: new Response(null, { status }) })
const failure = (status: number, message = 'Not Found') =>
  Promise.resolve({
    error: { message: [message] },
    response: new Response(null, { status }),
  })

function renderPage(
  page: 'claude' | 'scripts' = 'claude',
  modules: ModuleStateDto[] | null = null,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ModulesProvider value={modules}>
        {page === 'claude' ? (
          <AssistantsPage email="owner@example.test" />
        ) : (
          <ScriptKeys email="owner@example.test" />
        )}
      </ModulesProvider>
    </QueryClientProvider>,
  )
}

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  // Sheets pick their side from a media query: a wide screen here.
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })
})

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  api.accessTokensControllerList.mockImplementation(() => ok([TOKEN]))
  api.accessTokensControllerAudit.mockImplementation(() => ok([]))
  api.oAuthConsentControllerGrants.mockImplementation(() => ok([GRANT]))
  api.oAuthConsentControllerAudit.mockImplementation(() => ok([]))
  api.assistantJournalControllerList.mockImplementation(() => ok([]))
  api.oAuthControllerMetadata.mockImplementation(() =>
    ok({ issuer: 'https://mcp.example.test' }),
  )
})

const createdToken = (overrides: Partial<AccessTokenDto> = {}) =>
  ok(
    {
      ...TOKEN,
      id: '30000000-0000-4000-8000-000000000002',
      name: 'Claude sur Mac 2',
      ...overrides,
      token: PLAIN_TOKEN,
    },
    201,
  )

/** Each assistant's card, « Claude, connecté ». */
const ROW_NAMES = {
  Claude: /^Claude,/,
  ChatGPT: /^ChatGPT,/,
  Gemini: /^Gemini,/,
} as const

/** Opens an assistant's window from its card. */
async function openAssistant(
  user: ReturnType<typeof userEvent.setup>,
  name: 'Claude' | 'ChatGPT' | 'Gemini',
) {
  await user.click(await screen.findByRole('button', { name: ROW_NAMES[name] }))
}

/** « Accès », a row of the page that unfolds its list (#1291, #1788). */
async function openAccesses(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /^Accès/ }))
  return screen.findByRole('list', { name: 'Accès actifs' })
}

describe('AssistantsPage', () => {
  it('shows each assistant, Claude connected, ChatGPT and Gemini not yet', async () => {
    renderPage()
    const assistants = await screen.findByRole('list', { name: 'Assistants' })
    const [claude, chatgpt, gemini] =
      within(assistants).getAllByRole('listitem')
    await waitFor(() =>
      expect(within(claude).getByRole('button')).toHaveAccessibleName(
        'Claude, connecté',
      ),
    )
    expect(within(chatgpt).getByRole('button')).toHaveAccessibleName(
      'ChatGPT, pas connecté',
    )
    expect(within(gemini).getByRole('button')).toHaveAccessibleName(
      'Gemini, pas connecté',
    )
    expect(within(gemini).getByRole('button')).toBeEnabled()
  })

  it('shows Gemini connected from the Gemini app or a Gemini CLI key (#1056)', async () => {
    api.oAuthConsentControllerGrants.mockImplementation(() =>
      ok([
        {
          ...GRANT,
          clientName: 'Gemini',
          redirectHost: 'oauth-redirect.googleusercontent.com',
        },
      ]),
    )
    renderPage()
    const assistants = await screen.findByRole('list', { name: 'Assistants' })
    const [, , gemini] = within(assistants).getAllByRole('listitem')
    await waitFor(() =>
      expect(within(gemini).getByRole('button')).toHaveAccessibleName(
        'Gemini, connecté',
      ),
    )
  })

  it('connects Gemini CLI on this Mac with its own command (#1056)', async () => {
    const user = userEvent.setup()
    api.accessTokensControllerCreate.mockImplementation(() =>
      createdToken({ name: 'Gemini CLI' }),
    )
    renderPage()
    await openAssistant(user, 'Gemini')
    await user.click(
      screen.getByRole('button', { name: 'Gemini CLI sur ce Mac' }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Que peut faire Gemini ?')
    await user.click(
      within(dialog).getByRole('button', { name: 'Lire seulement' }),
    )
    await user.click(within(dialog).getByRole('radio', { name: /30 jours/ }))
    await waitFor(() =>
      expect(api.accessTokensControllerCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { name: 'Gemini CLI', scope: 'read', expiresInDays: 30 },
        }),
      ),
    )
    const command = await within(dialog).findByRole('figure', {
      name: 'Commande',
    })
    expect(command).toHaveTextContent('gemini mcp add --scope user')
    expect(command).toHaveTextContent(`CAPI_API_TOKEN=${PLAIN_TOKEN}`)
    expect(command).toHaveTextContent(/capi node \S+index\.js/)
    expect(within(dialog).queryByRole('radio')).toBeNull()
  })

  it('says the Gemini app is not open in France yet, with the address (#1056)', async () => {
    const user = userEvent.setup()
    renderPage()
    await openAssistant(user, 'Gemini')
    const app = screen.getByRole('button', { name: /L’appli Gemini/ })
    await user.click(app)
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Pas encore disponible en France')
    expect(dialog).toHaveTextContent('Add a custom app')
    expect(
      await within(dialog).findByText('https://mcp.example.test/mcp'),
    ).toBeInTheDocument()
  })

  it('shows ChatGPT connected from a chatgpt.com grant (#1055)', async () => {
    api.oAuthConsentControllerGrants.mockImplementation(() =>
      ok([{ ...GRANT, clientName: 'ChatGPT', redirectHost: 'chatgpt.com' }]),
    )
    renderPage()
    const assistants = await screen.findByRole('list', { name: 'Assistants' })
    const [, chatgpt] = within(assistants).getAllByRole('listitem')
    await waitFor(() =>
      expect(within(chatgpt).getByRole('button')).toHaveAccessibleName(
        'ChatGPT, connecté',
      ),
    )
  })

  it('connects ChatGPT from its mark, with the address to paste (#1055)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('button', { name: /^ChatGPT,/ })
    expect(
      screen.queryByRole('button', { name: 'ChatGPT sur chatgpt.com' }),
    ).toBeNull()

    await openAssistant(user, 'ChatGPT')
    // Only ChatGPT's ways in its sheet.
    expect(
      screen.queryByRole('button', { name: /Claude sur ce Mac/ }),
    ).toBeNull()

    await user.click(
      screen.getByRole('button', { name: 'ChatGPT sur chatgpt.com' }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Add custom MCP server')
    expect(
      await within(dialog).findByText('https://mcp.example.test/mcp'),
    ).toBeInTheDocument()
  })

  it('shows what it can do as tiles with its two rules, greying a switched-off module (#1290)', async () => {
    const user = userEvent.setup()
    renderPage('claude', [
      { id: 'crypto', enabled: false },
      { id: 'salary', enabled: true },
    ] as ModuleStateDto[])
    // One row on the page, the parts in its panel.
    expect(screen.queryByTestId('capability-crypto')).toBeNull()
    await user.click(
      await screen.findByRole('button', { name: /Ce qu’il peut faire/ }),
    )
    const rules = screen.getByRole('list', { name: 'Ses règles' })
    expect(rules).toHaveTextContent('Demande avant')
    expect(rules).toHaveTextContent('Ne supprime jamais')

    const crypto = screen.getByTestId('capability-crypto')
    expect(crypto).toHaveAttribute('data-on', 'false')
    expect(crypto).toHaveAccessibleName('Suivre la crypto, module coupé')
    await user.click(crypto)
    expect(screen.getByText('Module coupé')).toBeInTheDocument()

    // A tap says how, and gives something to ask.
    await user.click(screen.getByTestId('capability-envelopes'))
    expect(
      screen.getByText('Mettre de côté pour un projet'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('« Mets 50 € dans l’enveloppe Vacances »'),
    ).toBeInTheDocument()

    expect(screen.getByTestId('capability-salary')).toHaveAttribute(
      'data-on',
      'true',
    )
    // The core is always there.
    expect(screen.getByTestId('capability-accounts')).toHaveAttribute(
      'data-on',
      'true',
    )
  })

  it('lists tokens and connected apps together, in plain words', async () => {
    const user = userEvent.setup()
    renderPage()

    const list = await openAccesses(user)
    const rows = within(list).getAllByRole('button')
    expect(rows).toHaveLength(2)
    // The last used first: the app, then the token never used.
    // Name, last use, what it may do in one word (#1054): the end date
    // is in its sheet.
    expect(rows[0]).toHaveTextContent(/^ClaudeUtilisé .+Lecture$/)
    expect(rows[1]).toHaveTextContent('Claude sur MacJamais utiliséClasse')
    expect(rows[1]).not.toHaveTextContent('2099')
    // Never the token, nor its prefix.
    expect(list).not.toHaveTextContent('fin_pat_')
  })

  it('offers the connector only while remote access is on', async () => {
    const user = userEvent.setup()
    renderPage()
    await openAssistant(user, 'Claude')
    expect(
      await screen.findByRole('button', {
        name: /Claude sur le téléphone et claude\.ai/,
      }),
    ).toBeInTheDocument()
  })

  it('hides the connector when the server has remote access off', async () => {
    api.oAuthConsentControllerGrants.mockImplementation(() => failure(404))
    const user = userEvent.setup()
    renderPage()

    // ChatGPT has no way in without remote access; Gemini keeps its CLI.
    expect(
      await screen.findByRole('button', { name: /^ChatGPT,/ }),
    ).toBeDisabled()
    await openAssistant(user, 'Gemini')
    expect(
      screen.getByRole('button', { name: 'Gemini CLI sur ce Mac' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /L’appli Gemini/ })).toBeNull()
    await user.keyboard('{Escape}')

    await openAssistant(user, 'Claude')
    expect(
      screen.queryByRole('button', { name: /téléphone et claude\.ai/ }),
    ).toBeNull()
    await user.keyboard('{Escape}')

    const list = await openAccesses(user)
    expect(within(list).getAllByRole('button')).toHaveLength(1)
  })

  it('connects Claude on this Mac in steps, then shows the setup with the token once', async () => {
    const user = userEvent.setup()
    api.accessTokensControllerCreate.mockImplementation(() => createdToken())
    renderPage()
    await openAssistant(user, 'Claude')

    await user.click(
      await screen.findByRole('button', { name: /Claude sur ce Mac/ }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('button', { name: '1. Accès' }),
    ).toHaveAttribute('aria-current', 'step')
    expect(dialog).toHaveTextContent('Que peut faire Claude ?')
    await user.click(
      within(dialog).getByRole('button', { name: 'Lire et classer' }),
    )
    expect(
      within(dialog).getByRole('button', { name: '2. Durée' }),
    ).toHaveAttribute('aria-current', 'step')
    expect(api.accessTokensControllerCreate).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('radio', { name: /90 jours/ }))

    await waitFor(() =>
      expect(api.accessTokensControllerCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          // « Claude sur Mac » is taken: the new one gets its own name.
          body: { name: 'Claude sur Mac 2', scope: 'write', expiresInDays: 90 },
        }),
      ),
    )
    expect(
      await within(dialog).findByRole('button', { name: '3. Installer' }),
    ).toHaveAttribute('aria-current', 'step')

    const config = within(dialog).getByRole('figure', {
      name: 'claude_desktop_config.json',
    })
    const parsed = JSON.parse(config.querySelector('pre')!.textContent) as {
      mcpServers: { finances: { env: Record<string, string> } }
    }
    expect(parsed.mcpServers.finances.env).toEqual({
      CAPI_API_URL: window.location.origin,
      CAPI_API_TOKEN: PLAIN_TOKEN,
    })

    await user.click(within(dialog).getByRole('radio', { name: 'Claude Code' }))
    const command = within(dialog).getByRole('figure', { name: 'Commande' })
    expect(command).toHaveTextContent(`claude mcp add finances --scope user`)
    expect(command).toHaveTextContent(`CAPI_API_TOKEN=${PLAIN_TOKEN}`)

    // The path typed once is in the snippet and remembered on this device.
    const path = within(dialog).getByLabelText(/Chemin de apps\/mcp/)
    await user.type(path, '/Users/owner/finances/apps/mcp/dist/index.js')
    await user.tab()
    expect(command).toHaveTextContent(
      '-- node /Users/owner/finances/apps/mcp/dist/index.js',
    )
    expect(localStorage.getItem('capi.mcp-server-path')).toBe(
      '/Users/owner/finances/apps/mcp/dist/index.js',
    )
    expect(JSON.stringify(localStorage)).not.toContain(PLAIN_TOKEN)

    // Closing forgets the token.
    await user.click(within(dialog).getByRole('button', { name: 'Terminé' }))
    await waitFor(() =>
      expect(screen.queryByText(new RegExp(PLAIN_TOKEN))).toBeNull(),
    )
  })

  it('makes a script its key in Sécurité, with an example (#1053)', async () => {
    const user = userEvent.setup()
    api.accessTokensControllerCreate.mockImplementation(() =>
      createdToken({ name: 'Script', scope: 'read', expiresAt: null }),
    )
    renderPage()
    await openAssistant(user, 'Claude')
    // Not on the assistants' page any more.
    await screen.findByRole('button', { name: /Claude sur ce Mac/ })
    expect(
      screen.queryByRole('button', { name: /Script ou autre outil/ }),
    ).toBeNull()
    cleanup()
    renderPage('scripts')

    await user.click(
      await screen.findByRole('button', { name: /Nouvelle clé/ }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Que peut faire ce script')
    expect(dialog).not.toHaveTextContent('Claude')
    await user.click(
      within(dialog).getByRole('button', { name: 'Lire seulement' }),
    )
    await user.click(within(dialog).getByRole('radio', { name: /Sans limite/ }))

    await waitFor(() =>
      expect(api.accessTokensControllerCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { name: 'Script', scope: 'read', expiresInDays: null },
        }),
      ),
    )
    const key = await within(dialog).findByRole('figure', {
      name: 'Clé d’accès',
    })
    expect(key).toHaveTextContent(PLAIN_TOKEN)
    expect(
      within(dialog).getByRole('figure', { name: 'Exemple' }),
    ).toHaveTextContent(`Authorization: Bearer ${PLAIN_TOKEN}`)
  })

  it('asks to sign in again when the session is not fresh, then creates the access', async () => {
    const user = userEvent.setup()
    api.accessTokensControllerCreate
      .mockImplementationOnce(() =>
        failure(403, 'Recent authentication required'),
      )
      .mockImplementationOnce(() => createdToken())
    api.authControllerLogin.mockImplementation(() => ok({ success: true }))
    renderPage()
    await openAssistant(user, 'Claude')

    await user.click(
      await screen.findByRole('button', { name: /Claude sur ce Mac/ }),
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(
      within(dialog).getByRole('button', { name: 'Lire seulement' }),
    )
    await user.click(within(dialog).getByRole('radio', { name: /30 jours/ }))

    const reauth = await screen.findByRole('dialog', {
      name: 'Confirmez votre identité',
    })
    expect(reauth).toHaveTextContent('Pour connecter Claude')
    expect(toast.error).not.toHaveBeenCalled()
    await user.type(within(reauth).getByLabelText('Mot de passe'), 'secret-pw')
    await user.click(within(reauth).getByRole('button', { name: 'Confirmer' }))

    const confirmed = await screen.findByRole('dialog', {
      name: 'Identité confirmée',
    })
    expect(api.accessTokensControllerCreate).toHaveBeenCalledTimes(1)
    await user.click(
      within(confirmed).getByRole('button', { name: 'Créer l’accès' }),
    )
    await waitFor(() =>
      expect(api.accessTokensControllerCreate).toHaveBeenCalledTimes(2),
    )
    expect(api.accessTokensControllerCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ expiresInDays: 30 }),
      }),
    )
    expect(
      await screen.findByRole('button', { name: '3. Installer' }),
    ).toHaveAttribute('aria-current', 'step')
  })

  it('gives the connector address to paste in claude.ai', async () => {
    const user = userEvent.setup()
    renderPage()
    await openAssistant(user, 'Claude')

    await user.click(
      await screen.findByRole('button', { name: /téléphone et claude\.ai/ }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(
      await within(dialog).findByRole('figure', {
        name: 'Adresse du connecteur',
      }),
    ).toHaveTextContent('https://mcp.example.test/mcp')
    expect(dialog).toHaveTextContent('vous validerez l’accès sur cette page')
  })

  it('offers the Capi Skill to download, with where to install it', async () => {
    const user = userEvent.setup()
    renderPage()
    await openAssistant(user, 'Claude')

    await user.click(
      await screen.findByRole('button', { name: /Le Skill Capi/ }),
    )
    const dialog = await screen.findByRole('dialog')
    const link = within(dialog).getByRole('link', {
      name: 'Télécharger le Skill',
    })
    expect(link).toHaveAttribute('href', '/capi-skill.zip')
    expect(link).toHaveAttribute('download', 'capi-skill.zip')
    expect(dialog).toHaveTextContent('Importer un skill')
    expect(dialog).toHaveTextContent('~/.claude/skills/')
  })

  it('says on the methods’ tile whether claude.ai holds the current Skill (#1057)', async () => {
    const user = userEvent.setup()
    api.oAuthConsentControllerGrants.mockImplementation(() =>
      ok([{ ...GRANT, skillVersion: '2026-01-02.0000000' }]),
    )
    const { unmount } = renderPage()
    await openAssistant(user, 'Claude')
    const old = await screen.findByRole('button', {
      name: 'Le Skill Capi, à mettre à jour',
    })
    expect(old).toHaveAttribute('data-done', 'false')
    await user.click(old)
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent(/Nouvelle version du \d+ \S+ \d{4}/)
    expect(dialog).toHaveTextContent('Supprimer')
    unmount()

    api.oAuthConsentControllerGrants.mockImplementation(() =>
      ok([{ ...GRANT, skillVersion: SKILL_VERSION }]),
    )
    renderPage()
    await openAssistant(user, 'Claude')
    expect(
      await screen.findByRole('button', { name: 'Le Skill Capi, à jour' }),
    ).toHaveAttribute('data-done', 'true')
  })

  it('leaves the methods to do when Claude never reported a Skill', async () => {
    const user = userEvent.setup()
    renderPage()
    await openAssistant(user, 'Claude')
    expect(
      await screen.findByRole('button', {
        name: 'Le Skill Capi, pas encore signalé par Claude',
      }),
    ).toHaveAttribute('data-done', 'false')
  })

  it('opens an access: its calls in plain words, then revokes it after confirmation', async () => {
    const user = userEvent.setup()
    const now = Date.now()
    const at = (minutes: number) =>
      new Date(now - minutes * 60_000).toISOString()
    const call = (
      id: string,
      method: string,
      route: string,
      minutes: number,
      statusCode = 200,
    ) => ({
      id,
      tokenId: TOKEN.id,
      tokenName: TOKEN.name,
      method,
      route,
      statusCode,
      createdAt: at(minutes),
    })
    api.accessTokensControllerAudit.mockImplementation(() =>
      ok([
        call('1', 'PATCH', '/api/transactions/:id', 1),
        call('2', 'PATCH', '/api/transactions/:id', 2),
        call('3', 'PATCH', '/api/transactions/:id', 3),
        call('4', 'GET', '/api/dashboard/review', 4),
        call('5', 'DELETE', '/api/transactions/:id', 5, 403),
      ]),
    )
    api.accessTokensControllerRevoke.mockImplementation(() =>
      ok(undefined, 204),
    )
    renderPage()

    const list = await openAccesses(user)
    await user.click(
      within(list).getByRole('button', { name: /Claude sur Mac/ }),
    )
    const sheet = await screen.findByRole('dialog', { name: 'Claude sur Mac' })
    expect(api.accessTokensControllerAudit).toHaveBeenCalledWith(
      expect.objectContaining({ query: { limit: 50, tokenId: TOKEN.id } }),
    )
    const calls = await within(sheet).findByRole('list', {
      name: 'Derniers appels',
    })
    const lines = within(calls).getAllByRole('listitem')
    expect(lines.map((line) => line.textContent)).toEqual([
      expect.stringContaining('a modifié 3 opérations'),
      expect.stringContaining('a lu le bilan du mois'),
      expect.stringMatching(/a voulu faire une modification.*Refusé/),
    ])
    expect(calls).not.toHaveTextContent('/api/')

    await user.click(within(sheet).getByRole('button', { name: 'Révoquer' }))
    const confirm = await screen.findByRole('dialog', {
      name: /Révoquer Claude sur Mac/,
    })
    expect(api.accessTokensControllerRevoke).not.toHaveBeenCalled()
    api.accessTokensControllerList.mockImplementation(() => ok([]))
    await user.click(within(confirm).getByRole('button', { name: 'Révoquer' }))

    await waitFor(() =>
      expect(api.accessTokensControllerRevoke).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: TOKEN.id } }),
      ),
    )
    expect(toast.success).toHaveBeenCalledWith('Accès retiré · Claude sur Mac')
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Accès actifs' })).getAllByRole(
          'button',
        ),
      ).toHaveLength(1),
    )
  })

  it('renames a token from its detail', async () => {
    const user = userEvent.setup()
    api.accessTokensControllerRename.mockImplementation(() =>
      ok({ ...TOKEN, name: 'Claude Code' }),
    )
    renderPage()

    const list = await openAccesses(user)
    await user.click(
      within(list).getByRole('button', { name: /Claude sur Mac/ }),
    )
    const sheet = await screen.findByRole('dialog', { name: 'Claude sur Mac' })
    await user.click(within(sheet).getByRole('button', { name: 'Renommer' }))
    const name = await screen.findByLabelText('Nom')
    await user.clear(name)
    await user.type(name, 'Claude Code')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(api.accessTokensControllerRename).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: TOKEN.id },
          body: { name: 'Claude Code' },
        }),
      ),
    )
    expect(
      await screen.findByRole('dialog', { name: 'Claude Code' }),
    ).toBeInTheDocument()
  })

  it('disconnects a connected app, which has no rename', async () => {
    const user = userEvent.setup()
    api.oAuthConsentControllerRevokeGrant.mockImplementation(() =>
      ok(undefined, 204),
    )
    renderPage()

    const list = await openAccesses(user)
    await user.click(within(list).getAllByRole('button')[0])
    const sheet = await screen.findByRole('dialog', { name: 'Claude' })
    expect(within(sheet).queryByRole('button', { name: 'Renommer' })).toBeNull()
    await user.click(within(sheet).getByRole('button', { name: 'Déconnecter' }))
    const confirm = await screen.findByRole('dialog', {
      name: /Déconnecter Claude/,
    })
    await user.click(
      within(confirm).getByRole('button', { name: 'Déconnecter' }),
    )
    await waitFor(() =>
      expect(api.oAuthConsentControllerRevokeGrant).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: GRANT.id } }),
      ),
    )
  })

  it('offers this Mac first in Claude’s sheet when the page is open on a Mac', async () => {
    const user = userEvent.setup()
    const agent = vi
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)')
    Object.defineProperty(navigator, 'maxTouchPoints', {
      configurable: true,
      value: 0,
    })
    renderPage()
    await openAssistant(user, 'Claude')
    const ways = within(
      screen.getByRole('list', { name: 'Connecter Claude' }),
    ).getAllByRole('button')
    expect(ways[0]).toHaveAccessibleName('Claude sur ce Mac, cet appareil')
    expect(ways[1]).toHaveAccessibleName('Claude sur le téléphone et claude.ai')
    agent.mockRestore()
  })

  it('says when nothing has access', async () => {
    api.accessTokensControllerList.mockImplementation(() => ok([]))
    api.oAuthConsentControllerGrants.mockImplementation(() => ok([]))
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: /^Accès/ }))
    expect(await screen.findByText('Aucun accès')).toBeInTheDocument()
  })
})
