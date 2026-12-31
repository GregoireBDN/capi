#!/usr/bin/env node
// What the iPhone says of the screen, as Maestro and VoiceOver get it: one
// line per text, with its place. A text that is drawn but absent from it is
// not read by anyone (#1885: a whole header lost that way).
//
//   maestro hierarchy | node read-screen.mjs
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/** The texts of a node of `maestro hierarchy` and of all it holds, in order. */
export function texts({ attributes = {}, children = [] }) {
  const { accessibilityText, text, title, value, hintText, bounds } = attributes
  const said = accessibilityText || text || title || value || hintText
  return [
    ...(said ? [`${bounds ?? '(no place)'} ${said}`] : []),
    ...children.flatMap(texts),
  ]
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = readFileSync(0, 'utf8')
  // Maestro may write a few words of its own before the tree.
  const start = out.search(/^\{/m)
  if (start < 0) console.log(`No tree from Maestro: ${out.slice(0, 300)}`)
  else console.log(texts(JSON.parse(out.slice(start))).join('\n'))
}
