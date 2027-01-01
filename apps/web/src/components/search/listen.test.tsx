// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyDiscreet } from '@capi/shared/discreet'
import type { AssistantReplyDto } from '#/api/types.gen'
import { setReadsAloud } from '#/lib/read-aloud'
import { ListenKey } from './ListenKey'
import type { CapiTurn } from './use-conversation'
import { useReader } from './use-reader'

const toast = vi.hoisted(() => ({ info: vi.fn() }))
vi.mock('#/lib/toast', () => ({ toast }))

const speak = vi.fn<(said: FakeUtterance) => void>()
const cancel = vi.fn()

class FakeUtterance {
  volume = 1
  voice: unknown = null
  lang = ''
  onend: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(readonly text: string) {}
}

/** A browser whose French voice speaks here, or sends the words away. */
function browserWith(...voices: { name: string; localService: boolean }[]) {
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
  vi.stubGlobal('speechSynthesis', {
    speaking: false,
    speak,
    cancel,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    getVoices: () => voices.map((voice) => ({ ...voice, lang: 'fr-FR' })),
  })
}
const THOMAS = { name: 'Thomas', localService: true }
const GOOGLE = { name: 'Google français', localService: false }

const turn = (id: number, title: string): CapiTurn => ({
  id,
  question: '?',
  state: 'answered',
  reply: {
    shape: 'figure',
    about: null,
    read: { account: null, period: null, unused: [], unknown: null },
    thing: null,
    title,
    amountCents: 12_000,
    words: null,
    caption: 'dépensés en décembre',
    gauge: null,
    chart: null,
    rows: [],
    note: null,
    link: null,
    choices: [],
    followUps: [],
    draft: null,
    prepared: null,
    knownUntil: null,
  } satisfies AssistantReplyDto,
})

function Keys({
  turns,
  listening = false,
}: {
  turns: CapiTurn[]
  listening?: boolean
}) {
  const { reading, wake } = useReader(turns, listening)
  return (
    <>
      <button type="button" onClick={wake}>
        Demander
      </button>
      {reading &&
        turns.map((one) => (
          <ListenKey
            key={one.id}
            isReading={reading.id === one.id}
            onPress={() => reading.toggle(one)}
          />
        ))}
    </>
  )
}

const COURSES = turn(0, 'Courses')
const SAID = 'Courses. cent vingt euros dépensés en décembre.'
const said = () => speak.mock.calls.map(([{ text }]) => text)

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  browserWith(GOOGLE, THOMAS)
})
afterEach(() => {
  cleanup()
  act(() => applyDiscreet(false))
  vi.unstubAllGlobals()
})

describe('« Écouter »', () => {
  it('reads with the voice of the device, then stops on a second tap', async () => {
    render(<Keys turns={[COURSES]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Écouter' }))
    expect(said()).toEqual([SAID])
    expect(speak.mock.calls[0][0].voice).toMatchObject(THOMAS)
    await userEvent.click(
      screen.getByRole('button', { name: 'Arrêter la lecture' }),
    )
    expect(cancel).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Écouter' })).toBeVisible()
  })

  it('is not there when every voice sends the words away', () => {
    browserWith(GOOGLE)
    render(<Keys turns={[COURSES]} />)
    expect(screen.queryByRole('button', { name: 'Écouter' })).toBeNull()
  })

  it('goes silent when the panel closes, the amounts hide or the mic opens', async () => {
    const { rerender, unmount } = render(<Keys turns={[COURSES]} />)
    const listen = () =>
      userEvent.click(screen.getByRole('button', { name: 'Écouter' }))
    await listen()
    act(() => applyDiscreet(true))
    expect(cancel).toHaveBeenCalledTimes(1)
    await listen()
    rerender(<Keys turns={[COURSES]} listening />)
    expect(cancel).toHaveBeenCalledTimes(2)
    await listen()
    unmount()
    expect(cancel).toHaveBeenCalledTimes(3)
  })

  it('reads each new answer by itself once switched on', async () => {
    setReadsAloud(true)
    const { rerender } = render(<Keys turns={[]} />)
    // Safari wants to have spoken under a tap first: silence.
    await userEvent.click(screen.getByRole('button', { name: 'Demander' }))
    expect(speak.mock.calls[0][0]).toMatchObject({ text: ' ', volume: 0 })
    rerender(<Keys turns={[COURSES]} />)
    expect(said()).toEqual([' ', SAID])
  })

  it('tells of the silent mode once, on an iPhone only', async () => {
    const listenOnce = async () => {
      render(<Keys turns={[COURSES]} />)
      await userEvent.click(screen.getByRole('button', { name: 'Écouter' }))
      cleanup()
    }
    await listenOnce()
    expect(toast.info).not.toHaveBeenCalled()
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone')
    await listenOnce()
    await listenOnce()
    expect(toast.info).toHaveBeenCalledExactlyOnceWith(
      'Pas de son ? Mode silencieux',
    )
  })
})
