import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import type { FastifyRequest } from 'fastify'
import { CurrentUser, JwtGuard, type RequestUser } from '#/auth'
import { AssistantService } from './assistant.service'
import { AskAssistantDto } from './dto/ask.dto'
import { AssistantReplyDto } from './dto/reply.dto'
import { SessionDocuments } from './session-documents'

@ApiTags('Assistant')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('assistant')
export class AssistantController {
  constructor(
    private readonly assistant: AssistantService,
    private readonly documents: SessionDocuments,
  ) {}

  // A POST so that the question is in the body: an address is logged.
  @Post('ask')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Answers a question about the user’s money',
    description:
      'Recognises the request by comparing the question with example phrases (no paid AI), reads its amount, days and names, and answers with the figures of the pages. Writes nothing; the question is neither stored nor logged. Not sure: up to three `choices`, sent back as `intent` with the same question.',
  })
  @ApiBody({ type: AskAssistantDto })
  @ApiOkResponse({ type: AssistantReplyDto })
  @ApiBadRequestResponse({ description: 'Empty or too long a question.' })
  ask(
    @Body() dto: AskAssistantDto,
    @CurrentUser() user: RequestUser,
    @Req() request: FastifyRequest,
  ): Promise<AssistantReplyDto> {
    return this.assistant.ask(
      dto,
      new Date(),
      this.documents.of(user.sub, request),
    )
  }
}
