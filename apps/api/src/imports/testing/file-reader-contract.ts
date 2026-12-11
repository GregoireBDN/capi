import { describe, expect, it } from 'vitest'
import type { FileReaders } from '#/common/files/file-reader'

/** A file in one format, as its readers see it. */
interface ReaderSample<File> {
  format: string
  file: File
}

export interface FileReaderContract<File, Reading> {
  readers: FileReaders<File, Reading>
  /** One file per registered format (anonymized fixtures only). */
  samples: () => ReaderSample<File>[] | Promise<ReaderSample<File>[]>
  /** Files no reader may take: empty, binary, another kind of file. */
  others: () => File[] | Promise<File[]>
  /** What every reading of a sample must hold, beyond not throwing. */
  check?: (reading: Reading, format: string) => void
}

/**
 * The contract every file reader passes (#974), run once per registry: a
 * format comes with a sample, its reader is the one that recognises it, reads
 * it without an error, and neither throws on nor takes a file of no format.
 */
export function describeFileReaders<File, Reading>(
  name: string,
  contract: FileReaderContract<File, Reading>,
): void {
  const { readers } = contract
  describe(`${name} readers (FileReader contract)`, () => {
    it('has a sample for every registered format, and no other', async () => {
      const formats = (await contract.samples()).map((s) => s.format)
      expect([...formats].sort()).toEqual([...readers.formats].sort())
    })

    it('recognises each sample as its own format', async () => {
      for (const { format, file } of await contract.samples()) {
        expect(readers.find(file)?.format, format).toBe(format)
        expect(readers.get(format)?.accepts(file), format).toBe(true)
      }
    })

    it('reads each sample without an error', async () => {
      for (const { format, file } of await contract.samples()) {
        const reading = readers.get(format)!.read(file)
        expect(reading, format).toBeTruthy()
        contract.check?.(reading, format)
      }
    })

    it('takes no file of another kind, and never throws on one', async () => {
      for (const file of await contract.others()) {
        for (const format of readers.formats) {
          expect(readers.get(format)!.accepts(file), format).toBe(false)
        }
      }
    })
  })
}
