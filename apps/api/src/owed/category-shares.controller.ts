import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth'
import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import { CategorySharesService } from './category-shares.service'
import { ShareCategoryDto, SharedCategoryDto } from './dto/category-shares.dto'

/** The categories shared with someone (#1879), a setting of the owner's. */
@ApiTags('Owed')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('shared-expenses')
@Controller('category-shares')
export class CategorySharesController {
  constructor(private readonly shares: CategorySharesService) {}

  @Get()
  @ApiOperation({
    summary: 'Shared categories',
    description:
      'The categories whose every expense is shared (« 60-40 sur les courses »), with each person’s part.',
  })
  @ApiOkResponse({ type: [SharedCategoryDto] })
  list(): Promise<SharedCategoryDto[]> {
    return this.shares.list()
  }

  @Put(':categoryId')
  @ApiOperation({
    summary: 'Share a category',
    description:
      'Sets everyone a category is shared with. Its expenses from the first month shared on get their shares at once and by themselves from then on, except those with a share of their own, « Juste pour moi », or of a subscription shared on its own or kept for oneself. A new part changes the expenses to come only. Session only.',
  })
  @ApiParam({ name: 'categoryId', type: String, format: 'uuid' })
  @ApiBody({ type: ShareCategoryDto })
  @ApiOkResponse({
    type: [SharedCategoryDto],
    description: 'The category as shared now; empty when it is not.',
  })
  @ApiBadRequestResponse({
    description:
      'Not an expense category, a person listed twice or archived, or parts above the whole.',
  })
  @ApiNotFoundResponse({ description: 'Unknown category or contact.' })
  @ApiConflictResponse({
    description: 'The category fills a fuel pot, which splits it already.',
  })
  share(
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Body() dto: ShareCategoryDto,
  ): Promise<SharedCategoryDto[]> {
    return this.shares.share(categoryId, dto)
  }
}
