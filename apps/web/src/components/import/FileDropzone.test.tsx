import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FileDropzone } from './FileDropzone'
import { ok, renderWithClient } from './test-fixtures'

const api = vi.hoisted(() => ({
  driveControllerPicker: vi.fn(),
  driveControllerFile: vi.fn(),
  oidcControllerDrive: vi.fn(),
}))
vi.mock('#/api', () => api)

const PICKER = {
  available: true,
  accessToken: null,
  expiresAt: null,
  apiKey: 'key',
  appId: '1',
}
const FILE_ID = '1AbCdEfGhIjKl_-0'

/** What the `/drive` frame would post to the screen. */
function fromFrame(data: unknown) {
  const frame = screen.getByTitle<HTMLIFrameElement>('Google Drive')
  window.dispatchEvent(
    new MessageEvent('message', {
      data,
      origin: window.location.origin,
      source: frame.contentWindow,
    }),
  )
}

describe('FileDropzone with Google Drive (#898)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.driveControllerPicker.mockResolvedValue(ok(PICKER))
    window.history.replaceState(null, '', '/import')
  })
  afterEach(() => vi.restoreAllMocks())

  it('shows the phone and Drive side by side when the server has Drive', async () => {
    renderWithClient(
      <FileDropzone
        onFile={vi.fn()}
        drive={{ key: 'import', accept: 'csv' }}
      />,
    )
    expect(
      await screen.findByRole('button', { name: 'Drive' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Fichier')).toBeInTheDocument()
  })

  it('stays as it was without Drive', async () => {
    api.driveControllerPicker.mockResolvedValue(
      ok({ ...PICKER, available: false }),
    )
    renderWithClient(
      <FileDropzone
        onFile={vi.fn()}
        drive={{ key: 'import', accept: 'csv' }}
      />,
    )
    expect(
      await screen.findByText('Choisir un fichier CSV'),
    ).toBeInTheDocument()
    await waitFor(() => expect(api.driveControllerPicker).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: 'Drive' })).toBeNull()
  })

  it('hands over the picked files, named as in Drive', async () => {
    api.driveControllerFile.mockResolvedValue({
      data: new Blob(['date;amount\n']),
      response: new Response(null, {
        headers: {
          'content-type': 'text/csv',
          'x-file-name': encodeURIComponent('Relevé.csv'),
        },
      }),
    })
    const onFiles = vi.fn()
    renderWithClient(
      <FileDropzone
        onFiles={onFiles}
        multiple
        drive={{ key: 'import', accept: 'releve' }}
      />,
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Drive' }))
    const frame = screen.getByTitle<HTMLIFrameElement>('Google Drive')
    expect(frame.getAttribute('src')).toBe('/drive?pour=releve&plusieurs=true')

    fromFrame({ source: 'capi-drive', kind: 'picked', fileIds: [FILE_ID] })
    await waitFor(() => expect(onFiles).toHaveBeenCalled())
    const [[files]] = onFiles.mock.calls as [[File[]]]
    expect(files[0].name).toBe('Relevé.csv')
    expect(files[0].type).toBe('text/csv')
    expect(api.driveControllerFile).toHaveBeenCalledWith(
      expect.objectContaining({ path: { fileId: FILE_ID }, parseAs: 'blob' }),
    )
  })

  it('ignores a message that is not its frame’s', async () => {
    const onFile = vi.fn()
    renderWithClient(
      <FileDropzone onFile={onFile} drive={{ key: 'import', accept: 'csv' }} />,
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Drive' }))
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'capi-drive', kind: 'picked', fileIds: [FILE_ID] },
        origin: window.location.origin,
        source: window,
      }),
    )
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'capi-drive', kind: 'picked', fileIds: [FILE_ID] },
        origin: 'https://evil.test',
      }),
    )
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(api.driveControllerFile).not.toHaveBeenCalled()
  })

  it('sends the page to Google the first time, to come back here', async () => {
    api.oidcControllerDrive.mockResolvedValue(
      ok({ url: 'https://accounts.test/o' }),
    )
    const assign = vi.fn()
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      ...window.location,
      href: `${window.location.origin}/accounts/7?drive=erreur`,
      origin: window.location.origin,
      assign,
    })
    renderWithClient(
      <FileDropzone
        onFile={vi.fn()}
        drive={{ key: 'crypto-x', accept: 'csv' }}
      />,
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Drive' }))
    fromFrame({ source: 'capi-drive', kind: 'consent' })
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith('https://accounts.test/o'),
    )
    expect(api.oidcControllerDrive).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { provider: 'google' },
        body: { back: '/accounts/7?depuis=crypto-x' },
      }),
    )
  })

  it('opens Drive by itself back from Google, and cleans the address', async () => {
    window.history.replaceState(
      null,
      '',
      '/import?x=1&drive=ouvert&depuis=import',
    )
    renderWithClient(
      <FileDropzone
        onFile={vi.fn()}
        drive={{ key: 'import', accept: 'csv' }}
      />,
    )
    expect(await screen.findByTitle('Google Drive')).toBeInTheDocument()
    expect(`${window.location.pathname}${window.location.search}`).toBe(
      '/import?x=1',
    )
  })

  it('says when Google said no', async () => {
    window.history.replaceState(null, '', '/import?drive=erreur&depuis=import')
    renderWithClient(
      <FileDropzone
        onFile={vi.fn()}
        drive={{ key: 'import', accept: 'csv' }}
      />,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Google Drive')
  })
})
