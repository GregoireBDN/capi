import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  NotificationKindSettingDto,
  NotificationSettingsDto,
} from '#/api/types.gen'
import { delayLabel } from './DelayChoice'
import type { NotificationFamily } from '@capi/shared/notifications'
import { NotificationsPage } from './NotificationsPage'
import { NotificationSubjectPage } from './NotificationSubjectPage'
import {
  daysLabel,
  hourLabel,
  KIND_WORDS,
  kindLine,
  repeatLabel,
} from '@capi/shared/notifications'

const api = vi.hoisted(() => ({
  notificationsControllerReadSettings: vi.fn(),
  notificationsControllerUpdateKind: vi.fn(),
  notificationsControllerUpdatePreferences: vi.fn(),
  notificationsControllerSwitchFamily: vi.fn(),
  notificationsControllerSetChannel: vi.fn(),
  notificationsControllerDevices: vi.fn(),
  notificationsControllerRemoveDevice: vi.fn(),
  nativeDevicesControllerDevices: vi.fn(),
  nativeDevicesControllerRemove: vi.fn(),
  categoriesControllerList: vi.fn(),
  budgetsControllerMonth: vi.fn(),
  accountsControllerList: vi.fn(),
}))
const push = vi.hoisted(() => ({
  readPushState: vi.fn(),
  turnPushOn: vi.fn(),
  turnPushOff: vi.fn(),
  sendTestPush: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('#/lib/pwa/push', () => push)
const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<object>()),
  useNavigate: () => navigate,
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))

const ok = <T,>(data: T, status = 200) =>
  Promise.resolve({ data, response: new Response(null, { status }) })

const kind = (
  over: Partial<NotificationKindSettingDto> &
    Pick<NotificationKindSettingDto, 'kind' | 'family'>,
): NotificationKindSettingDto => ({
  live: false,
  locked: false,
  enabled: true,
  channel: 'push',
  reminder: false,
  remindAtMinute: null,
  remindDays: null,
  onlyIfNothingNoted: null,
  remindDayOfMonth: null,
  staleAfterDays: null,
  minCount: null,
  thresholdPercent: null,
  thresholdCents: null,
  delayDays: null,
  scope: null,
  scopeIds: [],
  ...over,
})

const SETTINGS: NotificationSettingsDto = {
  quietHoursEnabled: true,
  quietStartMinute: 22 * 60,
  quietEndMinute: 8 * 60,
  digestEnabled: false,
  digestMinute: 19 * 60,
  kinds: [
    kind({
      kind: 'note_my_day',
      family: 'reminders',
      reminder: true,
      remindAtMinute: 21 * 60,
      remindDays: 127,
      onlyIfNothingNoted: true,
    }),
    kind({
      kind: 'close_month',
      family: 'reminders',
      live: true,
      reminder: true,
      remindAtMinute: 10 * 60,
      remindDays: 127,
      remindDayOfMonth: 3,
    }),
    kind({
      kind: 'statement_to_import',
      family: 'reminders',
      live: true,
      reminder: true,
      remindAtMinute: 10 * 60,
      remindDays: 1 << 5,
      staleAfterDays: 7,
    }),
    kind({
      kind: 'to_review',
      family: 'reminders',
      live: true,
      enabled: false,
      minCount: 1,
    }),
    kind({ kind: 'budget_over', family: 'budget', live: true }),
    kind({
      kind: 'budget_almost_reached',
      family: 'budget',
      live: true,
      enabled: false,
      thresholdPercent: 80,
      scope: 'categories',
    }),
    kind({
      kind: 'security_new_sign_in',
      family: 'security',
      locked: true,
      channel: 'both',
    }),
  ],
}

/** The page, or one subject's own. */
function renderPage(subject?: NotificationFamily) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      {subject ? (
        <NotificationSubjectPage family={subject} />
      ) : (
        <NotificationsPage />
      )}
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  // Radix Slider measures its thumb (#910).
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.clearAllMocks()
  api.notificationsControllerReadSettings.mockImplementation(() =>
    ok(structuredClone(SETTINGS)),
  )
  api.notificationsControllerDevices.mockImplementation(() => ok([]))
  api.nativeDevicesControllerDevices.mockImplementation(() => ok([]))
  api.categoriesControllerList.mockImplementation(() => ok([]))
  api.budgetsControllerMonth.mockImplementation(() =>
    ok({ items: [{ categoryId: 'c1', name: 'Courses' }] }),
  )
  api.notificationsControllerUpdateKind.mockImplementation(
    ({ body }: { body: object }) => ok(body),
  )
  push.readPushState.mockResolvedValue({ state: 'unsupported', endpoint: null })
})

describe('Réglages › Notifications (#722)', () => {
  it('shows one switch a subject, never the 31 notifications (#1645)', async () => {
    renderPage()
    const subjects = await screen.findByRole('region', {
      name: 'Me prévenir pour',
    })
    expect(
      within(subjects)
        .getAllByRole('switch')
        .map((each) => each.getAttribute('aria-label')),
    ).toEqual(['Rappels', 'Budget'])
    expect(within(subjects).getByRole('link')).toHaveTextContent(
      'Sécurité Toujours activé',
    )
    expect(screen.queryByText('Noter ma journée')).toBeNull()
    await userEvent.click(
      within(subjects).getByRole('button', { name: /^Budget/ }),
    )
    expect(navigate).toHaveBeenCalledWith({
      to: '/settings/notifications/$subject',
      params: { subject: 'budget' },
    })
  })

  it('switches a whole subject, as the server answers (#1645)', async () => {
    const off = structuredClone(SETTINGS)
    for (const each of off.kinds)
      if (each.family === 'budget') each.enabled = false
    api.notificationsControllerSwitchFamily.mockImplementation(() => ok(off))
    renderPage()
    const budget = await screen.findByRole('switch', { name: 'Budget' })
    expect(budget).toBeChecked()
    await userEvent.click(budget)
    expect(api.notificationsControllerSwitchFamily).toHaveBeenCalledWith(
      expect.objectContaining({ body: { family: 'budget', enabled: false } }),
    )
    await waitFor(() => expect(budget).not.toBeChecked())
  })

  it('says when and where, each row opening its choice (#1645)', async () => {
    api.notificationsControllerSetChannel.mockImplementation(() => ok(SETTINGS))
    api.notificationsControllerUpdatePreferences.mockImplementation(() =>
      ok({}),
    )
    renderPage()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Recevoir par Téléphone' }),
    )
    await userEvent.click(
      await screen.findByRole('radio', { name: 'Les deux' }),
    )
    expect(api.notificationsControllerSetChannel).toHaveBeenCalledWith(
      expect.objectContaining({ body: { channel: 'both' } }),
    )
    await userEvent.keyboard('{Escape}')
    await userEvent.click(
      screen.getByRole('button', { name: 'Ne pas déranger 22 h à 8 h' }),
    )
    await userEvent.click(await screen.findByRole('switch', { name: 'Activé' }))
    expect(api.notificationsControllerUpdatePreferences).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ quietHoursEnabled: false }),
      }),
    )
  })

  it('lists a subject’s notifications, each with its line', async () => {
    renderPage('reminders')
    expect(await screen.findByText('Noter ma journée')).toBeInTheDocument()
    expect(
      screen.getByText('21 h, tous les jours · bientôt'),
    ).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Rappels' })).toBeChecked()
    expect(screen.queryByText('Budget dépassé')).toBeNull()
  })

  it('lists the phone of the installed app and takes it off (#1352)', async () => {
    api.nativeDevicesControllerDevices.mockImplementation(() =>
      ok([
        {
          id: 'p1',
          deviceName: 'iPhone',
          model: 'iphone',
          createdAt: '2026-12-27T09:00:00.000Z',
          lastUsedAt: null,
        },
      ]),
    )
    api.nativeDevicesControllerRemove.mockImplementation(() => ok(undefined))
    renderPage()
    await userEvent.click(
      await screen.findByRole('button', { name: /^Appareils/ }),
    )
    expect(await screen.findByText('App Capi')).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: 'Retirer iPhone' }),
    )
    await waitFor(() =>
      expect(api.nativeDevicesControllerRemove).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: 'p1' } }),
      ),
    )
  })

  it('saves a switch at once', async () => {
    renderPage('budget')
    await userEvent.click(
      await screen.findByRole('switch', { name: 'Budget dépassé' }),
    )
    expect(api.notificationsControllerUpdateKind).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { kind: 'budget_over', enabled: false, channel: 'push' },
      }),
    )
  })

  it('keeps security on', async () => {
    renderPage('security')
    expect(
      await screen.findByRole('switch', { name: 'Nouvelle connexion' }),
    ).toBeDisabled()
  })

  it('opens a reminder’s sheet: channel, time, days, preview', async () => {
    renderPage('reminders')
    await userEvent.click(
      await screen.findByRole('button', { name: /Noter ma journée/ }),
    )
    const sheet = await screen.findByRole('dialog')
    // Laid out as iOS draws it: the bold title, then the text (#723).
    const preview = within(sheet).getByRole('img', {
      name: `Aperçu : Noter ma journée. ${KIND_WORDS.note_my_day.example}`,
    })
    expect(within(preview).getByText('Noter ma journée')).toBeVisible()
    expect(
      within(preview).getByText(KIND_WORDS.note_my_day.example),
    ).toBeVisible()
    await userEvent.click(within(sheet).getByRole('radio', { name: /Email/ }))
    expect(api.notificationsControllerUpdateKind).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { kind: 'note_my_day', enabled: true, channel: 'email' },
      }),
    )
    // The days behind one « Répéter » row, like the iPhone's Réveil (#908).
    const repeat = within(sheet).getByRole('button', { name: /Répéter/ })
    expect(repeat).toHaveTextContent('Tous les jours')
    expect(within(sheet).queryByRole('button', { name: 'samedi' })).toBeNull()
    await userEvent.click(repeat)
    await userEvent.click(within(sheet).getByRole('button', { name: 'samedi' }))
    expect(api.notificationsControllerUpdateKind).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ remindDays: 127 ^ (1 << 5) }),
      }),
    )
    // The time on a wheel, 24 h, never the native AM/PM field (#908).
    const hours = within(sheet).getByRole('spinbutton', { name: 'Heures' })
    expect(hours).toHaveAttribute('aria-valuenow', '21')
    hours.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(api.notificationsControllerUpdateKind).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ remindAtMinute: 22 * 60 }),
      }),
    )
    // « Seulement si je n’ai rien noté aujourd’hui » (#723).
    const onlyIf = within(sheet).getByRole('switch', {
      name: 'Seulement si je n’ai rien noté aujourd’hui',
    })
    expect(onlyIf).toBeChecked()
    await userEvent.click(onlyIf)
    expect(api.notificationsControllerUpdateKind).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ onlyIfNothingNoted: false }),
      }),
    )
  })

  it('« Clôturer le mois »: a day of the month instead of days (#724)', async () => {
    renderPage('reminders')
    expect(await screen.findByText('Le 3 du mois, 10 h')).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: /Clôturer le mois/ }),
    )
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).queryByRole('button', { name: 'samedi' })).toBeNull()
    expect(within(sheet).getByText('Le 3 du mois')).toBeVisible()
    await userEvent.click(
      within(sheet).getByRole('button', { name: 'Jour suivant' }),
    )
    expect(api.notificationsControllerUpdateKind).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          kind: 'close_month',
          remindDayOfMonth: 4,
        }),
      }),
    )
  })

  it('« Relevé à importer » and « Opérations à revoir »: their own option (#724)', async () => {
    renderPage('reminders')
    expect(await screen.findByText('À l’heure du résumé')).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: /Relevé à importer/ }),
    )
    let sheet = await screen.findByRole('dialog')
    // One row with the delay in words, opening the choices (#909).
    await userEvent.click(within(sheet).getByRole('button', { name: /Après/ }))
    await userEvent.click(
      within(sheet).getByRole('radio', { name: '2 semaines' }),
    )
    expect(api.notificationsControllerUpdateKind).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ staleAfterDays: 14 }),
      }),
    )
    await userEvent.keyboard('{Escape}')
    await userEvent.click(
      screen.getByRole('button', { name: /Opérations à revoir/ }),
    )
    sheet = await screen.findByRole('dialog', { name: 'Opérations à revoir' })
    // No time of its own: it comes with the digest.
    expect(within(sheet).queryByLabelText('Heure')).toBeNull()
    await userEvent.click(
      within(sheet).getByRole('radio', { name: '10 opérations' }),
    )
    expect(api.notificationsControllerUpdateKind).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ kind: 'to_review', minCount: 10 }),
      }),
    )
  })

  it('« Budget presque atteint »: its threshold and categories (#725)', async () => {
    renderPage('budget')
    await userEvent.click(
      await screen.findByRole('button', { name: /Budget presque atteint/ }),
    )
    const sheet = await screen.findByRole('dialog')
    // A slider from 50 to 95 % by 5 (#910), saved once let go.
    const slider = within(sheet).getByRole('slider', { name: 'Prévenir à' })
    expect(slider).toHaveAttribute('aria-valuetext', '80 %')
    slider.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(api.notificationsControllerUpdateKind).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          kind: 'budget_almost_reached',
          thresholdPercent: 85,
        }),
      }),
    )
    // The budget lines; « Toutes » while none is chosen.
    expect(
      within(sheet).getByRole('button', { name: 'Toutes', pressed: true }),
    ).toBeInTheDocument()
    await userEvent.click(
      await within(sheet).findByRole('button', { name: 'Courses' }),
    )
    expect(api.notificationsControllerUpdateKind).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ scopeIds: ['c1'] }),
      }),
    )
  })

  it('offers the option only where it exists', async () => {
    renderPage('budget')
    await userEvent.click(
      await screen.findByRole('button', { name: /Budget dépassé/ }),
    )
    const sheet = await screen.findByRole('dialog')
    expect(
      within(sheet).queryByRole('switch', { name: /rien noté/ }),
    ).toBeNull()
  })
})

describe('notification labels', () => {
  it('says hours, days and the channel in a few words', () => {
    expect(hourLabel(21 * 60)).toBe('21 h')
    expect(hourLabel(8 * 60 + 5)).toBe('8 h 05')
    expect(daysLabel(127)).toBe('tous les jours')
    expect(repeatLabel(0b0011111)).toBe('En semaine')
    expect(repeatLabel(0b0010101)).toBe('Lu Me Ve')
    expect(daysLabel(1 << 5)).toBe('le samedi')
    expect(daysLabel(0b11)).toBe('2 jours')
    expect(
      kindLine(
        kind({ kind: 'budget_over', family: 'budget', live: true }),
        KIND_WORDS.budget_over,
      ),
    ).toBeUndefined()
    expect(
      kindLine(
        kind({
          kind: 'security_new_sign_in',
          family: 'security',
          live: true,
          channel: 'both',
        }),
        KIND_WORDS.security_new_sign_in,
      ),
    ).toBe('Téléphone et email')
  })

  it('names every kind the API lists', () => {
    // The API's catalogue, read as text: the two apps share no code.
    const source = readFileSync(
      resolve(process.cwd(), '../api/src/notifications/notification-kinds.ts'),
      'utf8',
    )
    const listed = [...source.matchAll(/^ {2}(\w+): later\(/gm)].map(
      (match) => match[1],
    )
    expect(listed).toHaveLength(31)
    expect(Object.keys(KIND_WORDS).sort()).toEqual(listed.sort())
  })
})

describe('delayLabel (#909)', () => {
  it('says a delay in words', () => {
    expect(delayLabel(1)).toBe('1 jour')
    expect(delayLabel(7)).toBe('1 semaine')
    expect(delayLabel(14)).toBe('2 semaines')
    expect(delayLabel(15)).toBe('15 jours')
    expect(delayLabel(30)).toBe('1 mois')
    expect(delayLabel(60)).toBe('2 mois')
  })
})
