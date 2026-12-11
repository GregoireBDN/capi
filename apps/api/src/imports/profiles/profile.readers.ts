import type { BankFile, BankReader } from '#/imports/readers/bank-file'
import { savedProfileOf, standardProfileOf } from './detect-format'
import { parseCashCsv } from './parse-with-profile'
import type { CsvProfile } from './profile.types'
import { CsvFormatError } from './read-table'

/** A profile of investment movements never reads into a bank account. */
function cashProfile(profile: CsvProfile | null | undefined): CsvProfile {
  if (!profile) throw new CsvFormatError('No profile reads this file')
  if (profile.target !== 'cash') {
    throw new CsvFormatError(
      'This file holds investment movements: it cannot be imported into a bank account',
    )
  }
  return profile
}

function savedProfile(file: BankFile) {
  return file.header ? savedProfileOf(file.header, file.profiles ?? []) : null
}

/** A CSV read with a profile the user saved for its header (#431). */
export const savedProfileReader: BankReader = {
  format: 'csv_profile',
  accepts: (file) => savedProfile(file) !== null,
  read: (file) => {
    const profile = file.profile ?? savedProfile(file)
    const rows = parseCashCsv(file.bytes, cashProfile(profile))
    return { ...rows, profileId: profile?.id }
  },
}

/** Capi's standard format: date, amount, label and balance columns. */
export const standardCsvReader: BankReader = {
  format: 'standard_csv',
  accepts: (file) =>
    file.header !== undefined && standardProfileOf(file.header) !== null,
  read: (file) => {
    const profile =
      file.profile ?? (file.header ? standardProfileOf(file.header) : null)
    return parseCashCsv(file.bytes, cashProfile(profile))
  },
}
