import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  NotificationKindSettingDto,
  NotificationSettingsDto,
} from '#/api/types.gen'
import { NotificationsPage } from './NotificationsPage'
import { daysLabel, hourLabel, kindLine, KINDS, minuteOf } from './kinds'

const api = vi.hoisted(() => ({
  notificationsControllerReadSettings: vi.fn(),
  notificationsControllerUpdateKind: vi.fn(),
  notificationsControllerUpdatePreferences: vi.fn(),
  notificationsControllerDevices: vi.fn(),
  notificationsControllerRemoveDevice: vi.fn(),
}))
const push = vi.hoisted(() => ({
  readPushState: vi.fn(),
  turnPushOn: vi.fn(),
  turnPushOff: vi.fn(),
  sendTestPush: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('#/lib/pwa/push', () => push)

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
    kind({ kind: 'budget_over', family: 'budget', live: true }),
    kind({
      kind: 'security_new_sign_in',
      family: 'security',
      locked: true,
      channel: 'both',
    }),
  ],
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <NotificationsPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  api.notificationsControllerReadSettings.mockImplementation(() =>
    ok(structuredClone(SETTINGS)),
  )
  api.notificationsControllerDevices.mockImplementation(() => ok([]))
  api.notificationsControllerUpdateKind.mockImplementation(
    ({ body }: { body: object }) => ok(body),
  )
  push.readPushState.mockResolvedValue({ state: 'unsupported', endpoint: null })
})

describe('Réglages › Notifications (#722)', () => {
  it('lists every notification by family, with its line', async () => {
    renderPage()
    const reminders = await screen.findByRole('region', { name: 'Rappels' })
    expect(within(reminders).getByText('Noter ma journée')).toBeInTheDocument()
    expect(
      within(reminders).getByText('21 h, tous les jours · bientôt'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: 'Budget et soldes' }),
    ).toBeInTheDocument()
    expect(screen.getByText('22 h – 8 h')).toBeInTheDocument()
  })

  it('saves a switch at once', async () => {
    renderPage()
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
    renderPage()
    expect(
      await screen.findByRole('switch', { name: 'Nouvelle connexion' }),
    ).toBeDisabled()
  })

  it('opens a reminder’s sheet: channel, days, preview', async () => {
    renderPage()
    await userEvent.click(
      await screen.findByRole('button', { name: /Noter ma journée/ }),
    )
    const sheet = await screen.findByRole('dialog')
    // Laid out as iOS draws it: the bold title, then the text (#723).
    const preview = within(sheet).getByRole('img', {
      name: `Aperçu : Noter ma journée. ${KINDS.note_my_day.example}`,
    })
    expect(within(preview).getByText('Noter ma journée')).toBeVisible()
    expect(within(preview).getByText(KINDS.note_my_day.example)).toBeVisible()
    await userEvent.click(within(sheet).getByRole('radio', { name: /Email/ }))
    expect(api.notificationsControllerUpdateKind).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { kind: 'note_my_day', enabled: true, channel: 'email' },
      }),
    )
    await userEvent.click(within(sheet).getByRole('button', { name: 'samedi' }))
    expect(api.notificationsControllerUpdateKind).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ remindDays: 127 ^ (1 << 5) }),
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

  it('offers the option only where it exists', async () => {
    renderPage()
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
    expect(daysLabel(1 << 5)).toBe('le samedi')
    expect(daysLabel(0b11)).toBe('2 jours')
    expect(minuteOf('20:30')).toBe(20 * 60 + 30)
    expect(minuteOf('')).toBeNull()
    expect(
      kindLine(
        kind({ kind: 'budget_over', family: 'budget', live: true }),
        KINDS.budget_over,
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
        KINDS.security_new_sign_in,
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
    expect(listed).toHaveLength(29)
    expect(Object.keys(KINDS).sort()).toEqual(listed.sort())
  })
})
