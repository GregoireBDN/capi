import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import { Controller, Get, Query, UseGuards } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { YearReviewDto, YearReviewQueryDto } from './dto/year-review.dto'
import { YearReviewService } from './year-review.service'

@ApiTags('Year review')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('year-review')
@Controller('year-review')
export class YearReviewController {
  constructor(private readonly yearReview: YearReviewService) {}

  @Get()
  @ApiOperation({
    summary: 'A year at a glance (« Bilan de l’année »)',
    description:
      'Income, expenses and what was kept over the year and month by month (transfers between own accounts never count, one-offs do), the categories that cost the most and the one that grew the most against the year before (like for like while the year is partial), the net worth at the start of the year and now, and, for the current year, the recurring debits’ yearly cost and the envelopes reached.',
  })
  // Explicit: the spec is generated without decorator metadata (tsx).
  @ApiQuery({ type: YearReviewQueryDto })
  @ApiOkResponse({ type: YearReviewDto })
  @ApiBadRequestResponse({ description: 'Invalid year.' })
  review(@Query() query: YearReviewQueryDto): Promise<YearReviewDto> {
    return this.yearReview.review(query.year)
  }
}
