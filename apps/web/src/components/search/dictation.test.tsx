// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Listening, SpeechReady } from './speech'
import { useDictation } from './use-dictation'
import { AskField } from './AskField'
import { useRef, useState } from 'react'

const toast = vi.hoisted(() => ({ error: vi.fn() }))
vi.mock('#/lib/toast', () => ({ toast }))

const available = vi.fn<(what: unknown) => Promise<SpeechReady>>()
const install = vi.fn<(what: unknown) => Promise<boolean>>()
let heard: FakeSpeech

const browser = (brand: string, mobile = false) =>
  Object.defineProperty(navigator, 'userAgentData', {
    configurable: true,
    value: { mobile, brands: [{ brand: 'Chromium' }, { brand }] },
  })

/** The browser's own recognition, told what it hears by the test. */
class FakeSpeech implements Listening {
  static available = available
  static install = install
  lang = ''
  interimResults = false
  processLocally = false
  onresult: Listening['onresult'] = null
  onerror: Listening['onerror'] = null
  onend: Listening['onend'] = null
  start = vi.fn()
  abort = vi.fn()
  stop = vi.fn(() => this.onend?.())
  constructor() {
    heard = this
  }
  says(...stretches: string[]) {
    act(() =>
      this.onresult?.({
        results: stretches.map((transcript) => [{ transcript }]),
      }),
    )
  }
}

function Field() {
  const [typed, setTyped] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const { dictation, leave } = useDictation({
    typed: () => field.current?.value ?? '',
    onWords: setTyped,
    onEnd: () => field.current?.focus(),
  })
  return (
    <AskField
      ref={field}
      value={typed}
      dictation={dictation}
      onAsk={() => undefined}
      onGive={() => undefined}
      onChange={({ target }) => {
        leave()
        setTyped(target.value)
      }}
      aria-label="Question"
    />
  )
}

const said = () => screen.getByRole<HTMLInputElement>('textbox').value

describe('a question said aloud, on a computer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    available.mockResolvedValue('available')
    install.mockResolvedValue(true)
    vi.stubGlobal('SpeechRecognition', FakeSpeech)
    browser('Google Chrome')
  })
  afterEach(() => {
    cleanup()
    Reflect.deleteProperty(navigator, 'userAgentData')
    vi.unstubAllGlobals()
  })

  it('has no microphone where the sound would leave the computer', async () => {
    vi.stubGlobal('SpeechRecognition', undefined)
    vi.stubGlobal('webkitSpeechRecognition', FakeSpeech)
    const { unmount } = render(<Field />)
    await act(async () => undefined)
    expect(screen.queryByRole('button', { name: 'Parler' })).toBeNull()
    unmount()

    vi.stubGlobal('SpeechRecognition', FakeSpeech)
    available.mockResolvedValue('unavailable')
    render(<Field />)
    await act(async () => undefined)
    expect(screen.queryByRole('button', { name: 'Parler' })).toBeNull()
  })

  it('asks nothing of a browser that is not Chrome on a computer', async () => {
    // Only asking can close the tab of the ones built on Chromium.
    for (const [brand, mobile] of [
      ['HeadlessChrome', false],
      ['Google Chrome', true],
    ] as const) {
      browser(brand, mobile)
      const { unmount } = render(<Field />)
      await act(async () => undefined)
      expect(screen.queryByRole('button', { name: 'Parler' })).toBeNull()
      unmount()
    }
    expect(available).not.toHaveBeenCalled()
  })

  it('writes the words as they come, on the computer only', async () => {
    render(<Field />)
    await userEvent.type(screen.getByRole('textbox'), 'alors')
    await userEvent.click(await screen.findByRole('button', { name: 'Parler' }))
    await screen.findByRole('button', { name: 'Arrêter d’écouter' })
    expect(heard).toMatchObject({ lang: 'fr-FR', processLocally: true })
    expect(heard.start).toHaveBeenCalledOnce()
    expect(install).not.toHaveBeenCalled()

    heard.says('combien')
    expect(said()).toBe('alors combien')
    heard.says('combien j’ai dépensé ', ' chez Picard')
    expect(said()).toBe('alors combien j’ai dépensé chez Picard')

    act(() => heard.onend?.())
    expect(screen.getByRole('button', { name: 'Parler' })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('textbox'))
  })

  it('gets the French voice the first time, then listens', async () => {
    available.mockResolvedValue('downloadable')
    let done: (got: boolean) => void = () => undefined
    install.mockReturnValue(new Promise((got) => (done = got)))
    render(<Field />)
    await userEvent.click(await screen.findByRole('button', { name: 'Parler' }))
    await screen.findByPlaceholderText('La voix s’installe…')
    expect(install).toHaveBeenCalledWith({
      langs: ['fr-FR'],
      processLocally: true,
    })
    await act(async () => done(true))
    expect(screen.getByPlaceholderText('Je vous écoute…')).toBeTruthy()
  })

  it('stops listening as soon as something is typed', async () => {
    render(<Field />)
    await userEvent.click(await screen.findByRole('button', { name: 'Parler' }))
    await screen.findByRole('button', { name: 'Arrêter d’écouter' })
    await userEvent.type(screen.getByRole('textbox'), 'x')
    expect(heard.abort).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Parler' })).toBeTruthy()
    heard.says('trop tard')
    expect(said()).toBe('x')
  })

  it('says why it does not listen, never that nothing was said', async () => {
    render(<Field />)
    await userEvent.click(await screen.findByRole('button', { name: 'Parler' }))
    await screen.findByRole('button', { name: 'Arrêter d’écouter' })
    heard.onerror?.({ error: 'no-speech' })
    expect(toast.error).not.toHaveBeenCalled()
    heard.onerror?.({ error: 'not-allowed' })
    expect(toast.error).toHaveBeenCalledWith(
      'Micro bloqué : autorisez-le dans le navigateur',
    )
  })
})
