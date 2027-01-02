import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard, TokenAccess } from '#/auth'
import {
  RequiresModule,
  RequiresOneOpen,
} from '#/database/request-scope/requires-module.decorator'
import { DividendProposalsService } from './dividend-proposals.service'
import { DividendProposalDto } from './dto/dividend-proposals.dto'

const ID_PARAM = { name: 'id', type: String, format: 'uuid' } as const
const ANNOUNCED_PARAM = {
  name: 'announcedId',
  type: String,
  format: 'uuid',
} as const

/** The dividends found (#1658): confirmed by `POST accounts/:id/dividends`. */
@ApiTags('Positions')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('investments')
@RequiresOneOpen('pea', 'securities')
@Controller()
export class DividendProposalsController {
  constructor(
    @Inject(DividendProposalsService)
    private readonly proposals: DividendProposalsService,
  ) {}

  @Get('dividends/proposals')
  @ApiOperation({
    summary: 'The dividends found, to confirm (#1658)',
    description:
      'What the securities held paid in the past year, computed from the quantity held the day before the ex-dividend day, before tax. They count nowhere until confirmed. Newest first.',
  })
  @ApiOkResponse({ type: [DividendProposalDto] })
  list(): Promise<DividendProposalDto[]> {
    return this.proposals.list()
  }

  @Put('accounts/:id/dividends/refusals/:announcedId')
  @TokenAccess('none')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Say a dividend found was not received',
    description: 'Never proposed again on this account. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiParam(ANNOUNCED_PARAM)
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: 'Archived, or holds no titles.' })
  @ApiNotFoundResponse()
  refuse(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('announcedId', ParseUUIDPipe) announcedId: string,
  ): Promise<void> {
    return this.proposals.refuse(id, announcedId)
  }

  @Delete('accounts/:id/dividends/refusals/:announcedId')
  @TokenAccess('none')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Propose it again',
    description: 'Takes « Pas reçu » back. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiParam(ANNOUNCED_PARAM)
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: 'Archived, or holds no titles.' })
  @ApiNotFoundResponse()
  takeBack(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('announcedId', ParseUUIDPipe) announcedId: string,
  ): Promise<void> {
    return this.proposals.takeBack(id, announcedId)
  }
}
