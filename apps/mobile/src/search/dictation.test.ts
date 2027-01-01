import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEAF, phoneDictation } from './dictation'
import type { PhoneSpeech } from '#/lib/phone-speech'

type Listener = (event: unknown) => void

/** An iPhone told what it hears by the test. */
function fakePhone({ french = true, granted = true } = {}) {
  const listeners = new Map<string, Listener>()
  const phone = {
    supportsOnDeviceRecognition: vi.fn(() => french),
    requestMicrophonePermissionsAsync: vi.fn(() =>
      Promise.resolve({ granted }),
    ),
    start: vi.fn(),
    stop: vi.fn(),
    abort: vi.fn(),
    setCategoryIOS: vi.fn(),
    setAudioSessionActiveIOS: vi.fn(),
    addListener: (name: string, listener: Listener) => {
      listeners.set(name, listener)
      return { remove: () => listeners.delete(name) }
    },
  }
  return {
    phone: phone as typeof phone & PhoneSpeech,
    says: (transcript: string) =>
      listeners.get('result')!({ results: transcript ? [{ transcript }] : [] }),
    fails: (error: string) => listeners.get('error')!({ error }),
    ends: () => listeners.get('end')!(null),
  }
}

const tell = vi.fn()
const onWords = vi.fn()
const settled = () => new Promise((done) => setTimeout(done))

function listening(kind?: Parameters<typeof fakePhone>[0]) {
  const iphone = fakePhone(kind)
  const dictation = phoneDictation(iphone.phone, tell)
  dictation.look()
  dictation.toggle({ before: 'alors', onWords })
  return { ...iphone, dictation }
}

describe('a question said to the iPhone (#1678)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('has no key on an iPhone that would send the sound to Apple', async () => {
    const { phone, dictation } = listening({ french: false })
    await settled()
    expect(dictation.state()).toBe('none')
    expect(phone.requestMicrophonePermissionsAsync).not.toHaveBeenCalled()
    expect(phone.start).not.toHaveBeenCalled()
  })

  it('listens in French, on the iPhone only, and records nothing', async () => {
    const { phone, dictation } = listening()
    await settled()
    expect(dictation.state()).toBe('listening')
    expect(phone.start.mock.calls).toEqual([
      [
        {
          lang: 'fr-FR',
          interimResults: true,
          requiresOnDeviceRecognition: true,
          iosTaskHint: 'dictation',
        },
      ],
    ])
  })

  it('writes the words as they come, and keeps them at the end', async () => {
    const { phone, says, ends, dictation } = listening()
    await settled()
    says('combien')
    says('combien chez Picard')
    says('')
    expect(onWords.mock.calls).toEqual([
      ['alors combien'],
      ['alors combien chez Picard'],
    ])
    dictation.toggle({ before: '', onWords })
    expect(phone.stop).toHaveBeenCalledOnce()
    // The last words come after the key.
    says('combien chez Picard hier')
    expect(onWords).toHaveBeenLastCalledWith('alors combien chez Picard hier')
    ends()
    expect(dictation.state()).toBe('ready')
    expect(tell).not.toHaveBeenCalled()
  })

  it('gives the sound back once the microphone is closed', async () => {
    const { phone, ends } = listening()
    await settled()
    expect(phone.setAudioSessionActiveIOS).not.toHaveBeenCalled()
    ends()
    expect(phone.setCategoryIOS).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'soloAmbient' }),
    )
    expect(phone.setAudioSessionActiveIOS).toHaveBeenCalledOnce()
  })

  it('stops as soon as it is left, and hears nothing more', async () => {
    const { phone, says, fails, ends, dictation } = listening()
    await settled()
    dictation.leave()
    expect(phone.abort).toHaveBeenCalledOnce()
    expect(dictation.state()).toBe('ready')
    says('trop tard')
    fails('aborted')
    expect(onWords).not.toHaveBeenCalled()
    expect(tell).not.toHaveBeenCalled()

    // Not again before the microphone is closed: its end is the old one's.
    dictation.toggle({ before: '', onWords })
    expect(phone.requestMicrophonePermissionsAsync).toHaveBeenCalledOnce()
    ends()
    dictation.toggle({ before: '', onWords })
    await settled()
    expect(phone.start).toHaveBeenCalledTimes(2)
  })

  it('never opens the microphone for a panel closed meanwhile', async () => {
    const { phone, dictation } = listening()
    dictation.leave()
    await settled()
    expect(phone.start).not.toHaveBeenCalled()
    expect(phone.abort).not.toHaveBeenCalled()
  })

  it('says why it does not listen, never that nothing was said', async () => {
    const refused = listening({ granted: false })
    await settled()
    expect(tell).toHaveBeenLastCalledWith(DEAF.denied)
    expect(refused.phone.start).not.toHaveBeenCalled()
    expect(refused.dictation.state()).toBe('ready')

    tell.mockClear()
    const silent = listening()
    await settled()
    silent.fails('no-speech')
    silent.ends()
    expect(tell).not.toHaveBeenCalled()

    const off = listening()
    await settled()
    off.fails('service-not-allowed')
    off.ends()
    expect(tell).toHaveBeenLastCalledWith(DEAF.off)
    expect(off.dictation.state()).toBe('ready')
  })

  it('takes the key away when its French is missing after all', async () => {
    const { fails, ends, dictation } = listening()
    await settled()
    fails('not-allowed')
    ends()
    expect(tell).toHaveBeenLastCalledWith(DEAF.noFrench)
    expect(dictation.state()).toBe('none')
  })
})
