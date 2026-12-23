// Expo's fingerprint of the native side of the app (the native modules, their
// versions, app.json): the same one means the same Xcode build, whatever
// changed in the JavaScript. `@expo/fingerprint` comes with `expo`.
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const fromApp = createRequire(join(here, '../package.json'))
const fromExpo = createRequire(fromApp.resolve('expo/package.json'))
const { createFingerprintAsync } = fromExpo('@expo/fingerprint')

const { hash } = await createFingerprintAsync(join(here, '..'), {
  platforms: ['ios'],
  silent: true,
  // How the app is built is part of what comes out.
  extraSources: [
    { type: 'file', filePath: 'e2e/build-ios.sh', reasons: ['the build'] },
  ],
})
console.log(hash)
