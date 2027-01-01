/**
 * The phone's files by address, for the specs: `expo-file-system` reads and
 * moves these. Synthetic names.
 */
export const phone = {
  files: new Map<string, number>(),
  texts: new Map<string, string>(),
  stuck: new Set<string>(),
  /** Folders that can be read, not emptied. */
  readOnly: new Set<string>(),
}

export function phoneFiles() {
  const join = (parts: (string | { uri: string })[]) =>
    parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/')
  class File {
    uri: string
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts)
    }
    get name() {
      return this.uri.slice(this.uri.lastIndexOf('/') + 1)
    }
    get size() {
      return phone.files.get(this.uri)
    }
    get parentDirectory() {
      return new Directory(this.uri.slice(0, this.uri.lastIndexOf('/')))
    }
    get exists() {
      return phone.files.has(this.uri)
    }
    textSync = () => phone.texts.get(this.uri) ?? ''
    write = (text: string) => {
      phone.files.set(this.uri, text.length)
      phone.texts.set(this.uri, text)
    }
    move = async (to: File) => {
      if (phone.stuck.has(this.name)) throw new Error('locked')
      if (phone.readOnly.has(this.parentDirectory.uri))
        throw new Error('read only')
      phone.files.set(to.uri, this.size!)
      phone.files.delete(this.uri)
      this.uri = to.uri
    }
    copy = async (to: File) => {
      if (phone.stuck.has(this.name)) throw new Error('locked')
      phone.files.set(to.uri, this.size!)
    }
    delete = () => void phone.files.delete(this.uri)
  }
  class Directory {
    uri: string
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts)
    }
    get name() {
      return this.uri.slice(this.uri.lastIndexOf('/') + 1)
    }
    private inside = () =>
      [...phone.files.keys()].filter((uri) => uri.startsWith(`${this.uri}/`))
    get exists() {
      return this.inside().length > 0
    }
    list = () => {
      const names = this.inside().map(
        (uri) => uri.slice(this.uri.length + 1).split('/')[0],
      )
      return [...new Set(names)].map((name) =>
        phone.files.has(`${this.uri}/${name}`)
          ? new File(this, name)
          : new Directory(this, name),
      )
    }
    create = () => undefined
    delete = () => this.inside().forEach((uri) => phone.files.delete(uri))
  }
  return { File, Directory, Paths: { document: 'docs', cache: 'cache' } }
}
