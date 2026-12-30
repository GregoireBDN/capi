/**
 * The addresses of the files the iPhone opened Capi with (#1768), until each
 * is gathered. Since iOS 26 a shared file is no longer left in
 * `Documents/Inbox`: the address is the one thing that says where it is.
 * In memory only, and no part of the phone's files, so that what reads the
 * address the app opens with needs nothing else.
 */
const handed = new Set<string>()

export const isFileAddress = (address: string) => address.startsWith('file:')

export function fileHanded(address: string) {
  if (isFileAddress(address)) handed.add(address)
}

export const handedFiles = (): readonly string[] => [...handed]

export function forgetHanded(address?: string) {
  if (address === undefined) handed.clear()
  else handed.delete(address)
}
