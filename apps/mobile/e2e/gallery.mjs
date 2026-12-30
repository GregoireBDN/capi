// One page with every screenshot of a run, the images inside it, so a single
// file opened from the pull request shows them all.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

const shots = process.argv[2]
// A run played in parts has one page a part (`captures-iphone-1.html`).
const page = process.argv[3] ?? 'captures-iphone.html'
const MODES = { light: 'Clair', dark: 'Sombre' }

const figure = (path) => `<figure>
<img alt="" src="data:image/png;base64,${readFileSync(path).toString('base64')}">
<figcaption>${basename(path, '.png')}</figcaption>
</figure>`

const sections = Object.entries(MODES).flatMap(([mode, title]) => {
  let files = []
  try {
    files = readdirSync(join(shots, mode)).filter((f) => f.endsWith('.png'))
  } catch {
    return [] // the run stopped before this mode
  }
  if (files.length === 0) return []
  const figures = files.sort().map((file) => figure(join(shots, mode, file)))
  return [`<h2>${title}</h2>\n<div>${figures.join('\n')}</div>`]
})

writeFileSync(
  join(shots, page),
  `<!doctype html>
<html lang="fr">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Capi sur iPhone</title>
<style>
body { margin: 24px; font: 16px system-ui; background: #eef1f6; color: #1c2333 }
div { display: flex; flex-wrap: wrap; gap: 20px }
figure { margin: 0; width: min(280px, 100%) }
img { width: 100%; border-radius: 32px; box-shadow: 0 6px 24px #1c233326 }
figcaption { margin-top: 8px; text-align: center }
</style>
${sections.join('\n')}
</html>
`,
)
