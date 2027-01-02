// Every flow of the iPhone checks starts with its header, `appId` then `---`
// (#1998). Maestro reads all the flows of a part before it plays one: a single
// file without a header stops the whole part.
import { readdirSync, readFileSync } from 'node:fs'

const folder = new URL('../apps/mobile/e2e/flows/', import.meta.url)
const HEADER = /^appId:[^\n]*\n(?:(?!- )[^\n]*\n)*?---$/m

// `config.yaml` is Maestro's own settings, not a flow.
const headless = readdirSync(folder)
  .filter((name) => name.endsWith('.yaml') && name !== 'config.yaml')
  .filter((name) => !HEADER.test(readFileSync(new URL(name, folder), 'utf8')))

for (const name of headless)
  console.error(
    `apps/mobile/e2e/flows/${name}: no header (\`appId: \${APP_ID}\` then \`---\`)`,
  )
process.exit(headless.length > 0 ? 1 : 0)
