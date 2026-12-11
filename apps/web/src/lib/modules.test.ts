import { describe, expect, it } from 'vitest'
import { isElementShown } from '#/components/dashboard/layout/catalogue'
import { isKindShown } from '#/components/notifications/kinds'
import { isModuleOn } from './modules'

/** What the core hides of a switched-off module (ADR 0013, #982). */
describe('switched-off modules (#982)', () => {
  const offEnvelopesForecast = (id: string) =>
    id !== 'envelopes' && id !== 'forecast'

  it('counts an unknown state as on', () => {
    expect(isModuleOn(null, 'envelopes')).toBe(true)
    expect(isModuleOn([{ id: 'envelopes', enabled: false }], 'envelopes')).toBe(
      false,
    )
    expect(isModuleOn([{ id: 'envelopes', enabled: false }], 'crypto')).toBe(
      true,
    )
  })

  it('hides a module’s dashboard cards, never a core one', () => {
    expect(isElementShown('envelopes', offEnvelopesForecast)).toBe(false)
    expect(isElementShown('forecast', offEnvelopesForecast)).toBe(false)
    expect(isElementShown('net_worth', offEnvelopesForecast)).toBe(true)
    expect(isElementShown('owed', offEnvelopesForecast)).toBe(true)
  })

  it('hides a module’s notification kinds, never a core one', () => {
    expect(isKindShown('envelope_due', offEnvelopesForecast)).toBe(false)
    expect(isKindShown('month_end_below_threshold', offEnvelopesForecast)).toBe(
      false,
    )
    expect(isKindShown('budget_over', offEnvelopesForecast)).toBe(true)
  })
})
