// `pnpm skill:zip` (#695): packs the « Capi » Skill (`skills/capi/`) into
// `dist/skill-capi.zip` (or the path given), to upload on claude.ai
// (Settings › Capabilities › Skills) after every change to `skills/capi/`:
// the account keeps the version it was given. Same builder as the zip the web
// app serves (`apps/web/scripts/build-skill-zip.mjs`), so both hold the same
// bytes for the same Skill.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { buildSkillZip } from '../apps/web/scripts/build-skill-zip.mjs'

const out = resolve(process.argv[2] ?? 'dist/skill-capi.zip')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, buildSkillZip())
console.warn(`Skill « capi » → ${relative(process.cwd(), out)}`)
