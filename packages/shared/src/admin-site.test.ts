import { describe, expect, it } from 'vitest'
import { adminElsewhere } from './admin-site'

const MESSAGE = 'Admin account signs in on the tailnet only'

describe('adminElsewhere', () => {
  it('reads where the admin account has to go', () => {
    expect(
      adminElsewhere({
        message: [MESSAGE],
        link: 'https://admin.example.test',
      }),
    ).toEqual({ link: 'https://admin.example.test' })
    expect(adminElsewhere({ message: MESSAGE })).toEqual({ link: null })
  })

  it('opens a web address only', () => {
    expect(
      adminElsewhere({ message: [MESSAGE], link: 'javascript:1' }),
    ).toEqual({ link: null })
  })

  it.each([
    null,
    undefined,
    MESSAGE,
    {},
    { message: ['Invalid credentials'], link: 'https://admin.example.test' },
  ])('leaves any other error alone (%j)', (error) => {
    expect(adminElsewhere(error)).toBeNull()
  })
})
