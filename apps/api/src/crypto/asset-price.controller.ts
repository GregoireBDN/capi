import {
  BadRequestException,
  Controller,
  Get,
  Param,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProperty,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth'
import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import { CryptoPricesService } from './crypto-prices.service'
import { ASSET_ID_DOC, ASSET_ID_PATTERN } from './dto/crypto.dto'

export class AssetPriceDto {
  @ApiProperty(ASSET_ID_DOC)
  assetId!: string

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Last known EUR price per unit (exact decimal); null when none is known.',
  })
  priceEur!: string | null
}

/** What one coin is worth, before any is held: « Combien tu en as ? » (#1954). */
@ApiTags('Crypto')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('crypto')
@Controller('crypto/prices')
export class AssetPriceController {
  constructor(private readonly prices: CryptoPricesService) {}

  @Get(':assetId')
  @ApiOperation({
    summary: 'The EUR price of one asset',
    description:
      'The stored price, asked from the price API first when it is missing or older than the cache TTL (only the asset id is sent). A failing price API never fails the request: the last known price, or null.',
  })
  @ApiParam({ name: 'assetId', type: String, example: 'bitcoin' })
  @ApiOkResponse({ type: AssetPriceDto })
  @ApiBadRequestResponse()
  async price(@Param('assetId') assetId: string): Promise<AssetPriceDto> {
    if (!ASSET_ID_PATTERN.test(assetId)) {
      throw new BadRequestException('assetId must be a provider asset id')
    }
    const { quotes } = await this.prices.quotes([assetId], 'auto')
    return { assetId, priceEur: quotes.get(assetId)?.priceEur ?? null }
  }
}
