/**
 * The port every file format implements (#974): one adapter per format,
 * registered by the module the format belongs to. `accepts` tells from the
 * header or the first page alone whether a file is in its format, and never
 * throws; `read` reads the whole file, its errors naming columns or lines
 * only, never the file's contents.
 */
export interface FileReader<File, Reading, Format extends string = string> {
  /** The format's id, stored with what is read (`cic_csv`, `binance`…). */
  readonly format: Format
  accepts(file: File): boolean
  read(file: File): Reading
}

/**
 * The readers of one kind of file, in the order they are tried: the first
 * that accepts a file reads it. A module adds its own with `register`.
 */
export class FileReaders<File, Reading, Format extends string = string> {
  private readonly readers: FileReader<File, Reading, Format>[] = []

  constructor(readers: FileReader<File, Reading, Format>[] = []) {
    for (const reader of readers) this.register(reader)
  }

  /** Adds a reader, tried after those already there. */
  register(reader: FileReader<File, Reading, Format>): void {
    if (this.get(reader.format)) {
      throw new Error(`A reader is already registered for ${reader.format}`)
    }
    this.readers.push(reader)
  }

  /** The reader of a format asked for by name. */
  get(format: string): FileReader<File, Reading, Format> | undefined {
    return this.readers.find((reader) => reader.format === format)
  }

  /** The first reader that accepts the file, or undefined: never guessed. */
  find(file: File): FileReader<File, Reading, Format> | undefined {
    return this.readers.find((reader) => reader.accepts(file))
  }

  /** Every registered format, in the order they are tried. */
  get formats(): Format[] {
    return this.readers.map((reader) => reader.format)
  }
}
