import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common'
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard, TokenAccess } from '#/auth'
import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import {
  AssistantJournalEntryDto,
  AssistantJournalQueryDto,
} from './assistant-journal.dto'
import { AssistantJournalService } from './assistant-journal.service'

/**
 * « Journal » of the Assistants page (#1058): what the assistants wrote,
 * read with the session only (an assistant does not read its own journal),
 * a page of the « Assistant IA » module.
 */
@ApiTags('Assistants')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('assistant')
@TokenAccess('none')
@Controller('assistant/journal')
export class AssistantJournalController {
  constructor(
    @Inject(AssistantJournalService)
    private readonly journal: AssistantJournalService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'What the assistants wrote',
    description:
      'One entry per write an assistant made with a token or a connected app, newest first, over the last twelve months: what kind of rows, how many, their ids, which access. Never a label, an amount or a note.',
  })
  @ApiQuery({
    name: 'before',
    required: false,
    type: String,
    description: 'Only entries written before this instant (the next page).',
  })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiOkResponse({ type: [AssistantJournalEntryDto] })
  list(
    @Query() query: AssistantJournalQueryDto,
  ): Promise<AssistantJournalEntryDto[]> {
    return this.journal.list({
      before: query.before,
      limit: query.limit ?? 100,
    })
  }
}
