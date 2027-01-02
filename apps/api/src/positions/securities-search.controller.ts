import {
  BadRequestException,
  Controller,
  DefaultValuePipe,
  Get,
  Inject,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth'
import { RequiresOneOpen } from '#/database/request-scope/requires-module.decorator'
import { FoundSecuritiesDto } from './dto/securities-search.dto'
import { SecuritiesSearchService } from './securities-search.service'

const SEARCH_MAX = 60

/**
 * The search by name (#1955). Not behind the investments module: the first
 * steps search a security before the account that switches it on is made.
 * Closed with the accounts it serves (`EARLY_MODULES`).
 */
@ApiTags('Positions')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresOneOpen('pea', 'securities')
@Controller('securities/search')
export class SecuritiesSearchController {
  constructor(
    @Inject(SecuritiesSearchService)
    private readonly securities: SecuritiesSearchService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Find a share or a fund by its name, ticker or ISIN',
    description:
      "In the user's own securities, then in the list kept with the app: nothing is asked outside. Without a text, the whole list, the most common first. A page at a time, each with the latest price the user has for it.",
  })
  @ApiQuery({
    name: 'q',
    type: String,
    required: false,
    description: 'A name, a ticker or an ISIN (60 characters at most).',
    example: 'msci world',
  })
  @ApiQuery({ name: 'page', type: Number, required: false, example: 1 })
  @ApiOkResponse({ type: FoundSecuritiesDto })
  @ApiBadRequestResponse()
  search(
    @Query('q') q: unknown,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  ): Promise<FoundSecuritiesDto> {
    const text = typeof q === 'string' ? q.trim() : ''
    if (text.length > SEARCH_MAX) {
      throw new BadRequestException(
        `q must be at most ${SEARCH_MAX} characters`,
      )
    }
    if (page < 1) throw new BadRequestException('page starts at 1')
    return this.securities.search(text, page)
  }
}
