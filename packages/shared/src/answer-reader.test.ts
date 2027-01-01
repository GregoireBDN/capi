import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { answerReader, frenchVoice, keepDiscreet } from './answer-reader'
import type { ConversationReply, Turn } from './conversation'
import { applyDiscreet } from './discreet'
import type { SpokenReply } from './spoken-answer'

type Reply = ConversationReply & SpokenReply

const reply = (title: string): Reply => ({
  shape: 'text',
  about: null,
  title,
  amountCents: null,
  words: null,
  caption: null,
  gauge: null,
  rows: [],
  note: null,
  choices: [],
  followUps: [],
  read: { account: null, period: null, unused: [], unknown: null },
  link: null,
  knownUntil: null,
})
const turn = (id: number, title: string): Turn<Reply> => ({
  id,
  question: '?',
  state: 'answered',
  reply: reply(title),
})

const say = vi.fn<(words: string, onEnd: () => void) => void>()
const hush = vi.fn()
const ends = (call: number) => say.mock.calls[call][1]()
let reader = answerReader<Reply>({ say, hush })

beforeEach(() => {
  vi.resetAllMocks()
  reader = answerReader<Reply>({ say, hush })
})
afterEach(() => applyDiscreet(false))

describe('answerReader', () => {
  it('reads an answer, and stops on a second tap', () => {
    const one = turn(0, 'Un')
    reader.toggle(one)
    expect(say).toHaveBeenCalledWith('Un.', expect.any(Function))
    expect(reader.reading()).toBe(0)
    reader.toggle(one)
    expect(hush).toHaveBeenCalledOnce()
    expect(reader.reading()).toBeNull()
  })

  it('is silent again once all is said', () => {
    reader.toggle(turn(0, 'Un'))
    ends(0)
    expect(reader.reading()).toBeNull()
    expect(hush).not.toHaveBeenCalled()
  })

  it('goes from one answer to another, whatever the first says of its end', () => {
    reader.toggle(turn(0, 'Un'))
    reader.toggle(turn(1, 'Deux'))
    ends(0)
    expect(reader.reading()).toBe(1)
  })

  it('stops when something else is asked, or all is started over', () => {
    const one = turn(0, 'Un')
    reader.toggle(one)
    reader.follow([one, { ...turn(1, ''), state: 'asking', reply: null }], true)
    expect(reader.reading()).toBeNull()
    reader.toggle(one)
    reader.follow([], true)
    expect(reader.reading()).toBeNull()
  })

  it('reads each new answer by itself only when asked to, once', () => {
    const one = turn(0, 'Un')
    reader.follow([one], false)
    expect(say).not.toHaveBeenCalled()
    // Turned on meanwhile: the answer already there is not read.
    reader.follow([one], true)
    expect(say).not.toHaveBeenCalled()
    const two = turn(1, 'Deux')
    reader.follow([one, two], true)
    // Saved: another turn, the same answer.
    reader.follow([one, { ...two, savedOn: '/budget' }], true)
    expect(say).toHaveBeenCalledOnce()
  })

  it('goes silent when the amounts are hidden', () => {
    const end = keepDiscreet(reader)
    reader.toggle(turn(0, 'Un'))
    applyDiscreet(true)
    expect(reader.reading()).toBeNull()
    reader.toggle(turn(0, 'Un'))
    end()
    expect(reader.reading()).toBeNull()
  })
})

describe('frenchVoice', () => {
  const voice = (name: string, lang = 'fr-FR', onDevice = true) => ({
    name,
    lang,
    onDevice,
  })
  const best = (...voices: ReturnType<typeof voice>[]) =>
    frenchVoice(voices)?.name

  it('never takes a voice that sends the words away', () => {
    expect(best(voice('Google français', 'fr-FR', false))).toBeUndefined()
    expect(
      best(voice('Google français', 'fr-FR', false), voice('Thomas')),
    ).toBe('Thomas')
  })

  it('prefers France, then the better voices, and leaves the robots', () => {
    expect(best(voice('Eddy (français)'), voice('Thomas'))).toBe('Thomas')
    expect(best(voice('Amélie', 'fr-CA'), voice('Thomas'))).toBe('Thomas')
    expect(best(voice('Thomas'), voice('Audrey (Enhanced)'))).toBe(
      'Audrey (Enhanced)',
    )
    expect(best(voice('Eddy'), voice('Amélie', 'fr_CA'))).toBe('Amélie')
    expect(best(voice('Samantha', 'en-US'), voice('Ana', 'fry'))).toBe(
      undefined,
    )
  })
})
