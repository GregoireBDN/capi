import { foldForMatch } from '#/common/fold-for-match'

/** What stands in a sentence for what was read and taken out of it. */
export const TAKEN = '#'

/**
 * A question being read: folded (no accent, lower case, plain spaces), and
 * shorter each time something is understood, so that a word is never read
 * twice (« carte resto » is an account, never a restaurant too).
 */
export class Sentence {
  private words: string

  constructor(text: string) {
    this.words = foldForMatch(text)
  }

  /** What is not read yet. */
  get left(): string {
    return this.words
  }

  has(pattern: RegExp): boolean {
    return pattern.test(this.words)
  }

  /** Reads a pattern and takes it out; `null` when it is not there. */
  take(pattern: RegExp): RegExpExecArray | null {
    const found = pattern.exec(this.words)
    if (!found) return null
    const before = this.words.slice(0, found.index)
    const after = this.words.slice(found.index + found[0].length)
    this.words = `${before} ${TAKEN} ${after}`.replace(/\s+/g, ' ').trim()
    return found
  }

  /** What is left of it, read apart. */
  keep(words: string): void {
    this.words = words.trim()
  }

  /** Takes out these very words, one after the other. */
  takeWords(words: string): boolean {
    return this.take(new RegExp(String.raw`\b${words}\b`)) !== null
  }
}
