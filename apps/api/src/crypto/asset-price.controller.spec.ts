import { BadRequestException } from '@nestjs/common'
import { describe, expect, it, vi } from 'vitest'
import { AssetPriceController } from './asset-price.controller'
import type { CryptoPricesService } from './crypto-prices.service'

function setup(priceEur: string | null) {
  const quotes = vi.fn(() =>
    Promise.resolve({
      quotes: new Map(priceEur ? [['bitcoin', { priceEur }]] : []),
      refreshFailed: priceEur === null,
    }),
  )
  return {
    quotes,
    controller: new AssetPriceController({
      quotes,
    } as unknown as CryptoPricesService),
  }
}

describe('AssetPriceController (#1954)', () => {
  it('gives the price of one coin, asked only when it is due', async () => {
    const { quotes, controller } = setup('61234.5')
    await expect(controller.price('bitcoin')).resolves.toEqual({
      assetId: 'bitcoin',
      priceEur: '61234.5',
    })
    expect(quotes).toHaveBeenCalledWith(['bitcoin'], 'auto')
  })

  it('answers null without a price, never an error', async () => {
    await expect(setup(null).controller.price('bitcoin')).resolves.toEqual({
      assetId: 'bitcoin',
      priceEur: null,
    })
  })

  it('sends nothing that is not an asset id', async () => {
    const { quotes, controller } = setup('1')
    await expect(controller.price('a b/../c')).rejects.toBeInstanceOf(
      BadRequestException,
    )
    expect(quotes).not.toHaveBeenCalled()
  })
})
