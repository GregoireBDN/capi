import { describe, expect, it } from 'vitest'
import { connect, jsonError } from '../test/mock-api.js'

/**
 * Switched-off modules (ADR 0013, #982): their routes answer 404, their
 * tools say so, and a core tool leaves their part out.
 */
describe('switched-off modules (#982)', () => {
  it('says a module tool is off instead of « not found »', async () => {
    const { call } = await connect({
      'GET /api/forecast': jsonError(404),
      'GET /api/modules': { modules: [], mcpToolsOff: ['month_end_forecast'] },
    })
    const result = await call('month_end_forecast')
    expect(result.isError).toBe(true)
    expect(result.text).toContain('Réglages › Modules')
  })

  it('says every tool is off while « Assistant IA » is (#1053)', async () => {
    const { call } = await connect({
      'GET /api/categories': jsonError(404),
      'GET /api/modules': { modules: [], mcpToolsOff: [], mcpOff: true },
    })
    const result = await call('list_categories')
    expect(result.isError).toBe(true)
    expect(result.text).toContain('module coupé')
  })

  it('keeps the API’s message for a 404 of a module that is on', async () => {
    const { call } = await connect({
      'GET /api/forecast': jsonError(404),
      'GET /api/modules': { modules: [], mcpToolsOff: [] },
    })
    const result = await call('month_end_forecast')
    expect(result.isError).toBe(true)
    expect(result.text).not.toContain('Réglages › Modules')
  })

  it('refuses to share a subscription while shared expenses are off', async () => {
    const { call, writes } = await connect({
      'GET /api/recurring': [],
      'GET /api/recurring/summary': {},
      'GET /api/contacts': jsonError(404),
    })
    const result = await call('review_subscriptions', {
      items: [
        {
          subscription: 'Netflix',
          action: 'confirm',
          share: { contact: 'Alex', how: 'moitié' },
        },
      ],
    })
    expect(result.isError).toBe(true)
    expect(result.text).toContain('Dépenses partagées est coupé')
    expect(writes()).toEqual([])
  })
})
