// The screenshots of a run, out of its log (see `log-captures.sh`):
//   gh api repos/GregoireBDN/capi/actions/jobs/<job id>/logs > job.log
//   node apps/mobile/e2e/read-captures.mjs job.log <folder>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const [log, folder] = process.argv.slice(2)
const shots = new Map()
const lines = readFileSync(log, 'utf8').matchAll(
  /CAPTURE ((?:light|dark)\/[\w-]+) ([\w+/=]+)/g,
)
for (const [, name, part] of lines)
  shots.set(name, (shots.get(name) ?? '') + part)
for (const [name, data] of shots) {
  const file = join(folder, `${name}.jpg`)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, Buffer.from(data, 'base64'))
}
console.log(`${shots.size} screenshots in ${folder}`)
