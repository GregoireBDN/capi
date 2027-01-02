import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { titleLogo } from '@capi/shared/title-logos'
import { TITLE_MARKS } from '@capi/shared/title-marks.gen'
import { expect, it } from 'vitest'

const FOLDERS = { mark: 'titles', picture: 'titles', bank: 'banks' } as const

// A picture of each kind kept by hand, one of a bank, then every mark drawn.
const ISINS = [
  ...['FR0000120073', 'FR0000121014', 'US5949181045', 'FR0000045072'],
  ...Object.keys(TITLE_MARKS),
]

it('has every logo of a title on the web and in the app (#1955)', () => {
  const missing = ISINS.map((isin) => titleLogo({ isin, name: '' })!)
    .flatMap(({ from, slug }) =>
      from === 'mark'
        ? [`public/titles/${slug}.svg`]
        : ['public', '../mobile/assets'].map(
            (root) => `${root}/${FOLDERS[from]}/${slug}.png`,
          ),
    )
    .filter((file) => !existsSync(resolve(process.cwd(), file)))
  expect(missing).toEqual([])
})
