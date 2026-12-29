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
    this.takeAt(found.index, found[0].length)
    return found
  }

  /** What is left of it, read apart. */
  keep(words: string): void {
    this.words = words.trim()
  }

  /**
   * Takes out these very words, one after the other; `after` is what must
   * come just before them (« chez »). Looked for as they are, never as a
   * pattern: they are a name someone typed.
   */
  takeWords(words: string, after?: RegExp): boolean {
    for (
      let at = this.words.indexOf(words);
      words !== '' && at !== -1;
      at = this.words.indexOf(words, at + 1)
    ) {
      if (!this.isWhole(at, at + words.length)) continue
      const lead = after ? after.exec(this.words.slice(0, at)) : null
      if (after && !lead) continue
      const from = lead ? lead.index : at
      this.takeAt(from, at + words.length - from)
      return true
    }
    return false
  }

  /** Whole words: « total », never the start of « totalement ». */
  private isWhole(from: number, to: number): boolean {
    const letter = /[\p{L}\p{N}]/u
    return (
      !letter.test(this.words.charAt(from - 1)) &&
      !letter.test(this.words.charAt(to))
    )
  }

  private takeAt(from: number, length: number): void {
    const before = this.words.slice(0, from)
    const after = this.words.slice(from + length)
    this.words = `${before} ${TAKEN} ${after}`.replace(/\s+/g, ' ').trim()
  }
}
