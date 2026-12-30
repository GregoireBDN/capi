import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth'
import {
  AssistantShopsDto,
  AssistantWordDto,
  AssistantWordsDto,
  LearnWordDto,
} from './dto/word.dto'
import { OwnWordsService } from './own-words.service'

@ApiTags('Assistant')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('assistant')
export class OwnWordsController {
  constructor(private readonly words: OwnWordsService) {}

  @Get('words')
  @ApiOperation({ summary: 'The words the user said the meaning of' })
  @ApiOkResponse({ type: AssistantWordsDto })
  async list(): Promise<AssistantWordsDto> {
    return { items: await this.words.list() }
  }

  @Get('shops')
  @ApiOperation({ summary: 'The shops a word can name' })
  @ApiOkResponse({ type: AssistantShopsDto })
  async shops(): Promise<AssistantShopsDto> {
    return { names: await this.words.shops() }
  }

  @Post('words')
  @ApiOperation({
    summary: 'Says what a word names',
    description:
      '« La salle » is Basic-Fit: read in every question from then on, by this user’s Capi alone. Said again, it takes the new meaning. Only the word and what it names are kept, encrypted; never the question.',
  })
  @ApiBody({ type: LearnWordDto })
  @ApiCreatedResponse({ type: AssistantWordDto })
  @ApiBadRequestResponse({
    description:
      'Too common a word (« la », « combien »), or an unknown thing.',
  })
  learn(@Body() dto: LearnWordDto): Promise<AssistantWordDto> {
    return this.words.learn(dto)
  }

  @Delete('words/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Forgets a word' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'No word with this id.' })
  async forget(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.words.forget(id)
  }
}
