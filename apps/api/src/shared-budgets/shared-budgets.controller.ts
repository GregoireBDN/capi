import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import '#/auth/request-user'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import {
  CreateSharedBudgetDto,
  CreateSharedLineDto,
  EndSharedLineDto,
  MapSharedLineDto,
  SharedBudgetMonthDto,
  SharedBudgetRefDto,
  SharedBudgetsDto,
  SharedBudgetSummaryDto,
  SharedLineDetailDto,
  SharedLineQueryDto,
  SharedMonthQueryDto,
  UpdateSharedLineDto,
} from './shared-budgets.dto'
import { SharedBudgetsService } from './shared-budgets.service'

/**
 * A budget shared with a linked user (#562): creating, joining, leaving,
 * its lines, the user's own categories for them, and a month. Ids travel in
 * the body or the query (shared rows, never a private row of the user's).
 * Every write is session only.
 */
@ApiTags('Budgets')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('shared-budget')
@Controller('shared-budgets')
export class SharedBudgetsController {
  constructor(private readonly shared: SharedBudgetsService) {}

  @Get()
  @ApiOperation({
    summary: 'List shared budgets',
    description:
      'The user’s shared budgets (#562) and the linked contacts a new one can be made with.',
  })
  @ApiOkResponse({ type: SharedBudgetsDto })
  list(): Promise<SharedBudgetsDto> {
    return this.shared.list()
  }

  @Post()
  @ApiOperation({
    summary: 'Start a shared budget',
    description:
      'With a contact linked to their Capi account (#561); they join it from their budget page. Session only.',
  })
  @ApiBody({ type: CreateSharedBudgetDto })
  @ApiOkResponse({ type: SharedBudgetSummaryDto })
  @ApiBadRequestResponse({ description: 'The contact is not linked.' })
  @ApiConflictResponse({ description: 'A budget with them already exists.' })
  @ApiNotFoundResponse({ description: 'Unknown contact.' })
  @HttpCode(200)
  create(@Body() dto: CreateSharedBudgetDto): Promise<SharedBudgetSummaryDto> {
    return this.shared.create(dto.contactId)
  }

  @Post('join')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Join a shared budget',
    description: 'Session only.',
  })
  @ApiBody({ type: SharedBudgetRefDto })
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'Not an invitation to the user.' })
  @ApiNotFoundResponse({ description: 'Unknown budget.' })
  async join(@Body() dto: SharedBudgetRefDto): Promise<void> {
    await this.shared.join(dto.budgetId)
  }

  @Post('leave')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Leave a shared budget',
    description:
      'Also declines an invitation or cancels one. The user’s own data stays; the budget’s history stays with the other, and goes with the last one out. Session only.',
  })
  @ApiBody({ type: SharedBudgetRefDto })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Unknown budget.' })
  async leave(@Body() dto: SharedBudgetRefDto): Promise<void> {
    await this.shared.leave(dto.budgetId)
  }

  @Get('month')
  @ApiOperation({
    summary: 'A month of a shared budget',
    description:
      'Writes the user’s own figures for the month, then reads both members’ per line (#562): target, total, each member’s part, compared like for like when a month is partial. Default: the current Europe/Paris month.',
  })
  @ApiQuery({ type: SharedMonthQueryDto })
  @ApiOkResponse({ type: SharedBudgetMonthDto })
  @ApiNotFoundResponse({ description: 'Unknown budget.' })
  month(@Query() query: SharedMonthQueryDto): Promise<SharedBudgetMonthDto> {
    return this.shared.month(query.budget, query.month)
  }

  @Get('line')
  @ApiOperation({
    summary: 'A shared line’s operations',
    description:
      'The user’s own operations of the month in the line, and the other’s only where they share them.',
  })
  @ApiQuery({ type: SharedLineQueryDto })
  @ApiOkResponse({ type: SharedLineDetailDto })
  @ApiNotFoundResponse({ description: 'Unknown line.' })
  line(@Query() query: SharedLineQueryDto): Promise<SharedLineDetailDto> {
    return this.shared.lineDetail(query.line, query.month)
  }

  @Post('lines')
  @HttpCode(204)
  @ApiOperation({ summary: 'Add a shared line', description: 'Session only.' })
  @ApiBody({ type: CreateSharedLineDto })
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'The user has not joined yet.' })
  @ApiNotFoundResponse({ description: 'Unknown budget.' })
  async createLine(@Body() dto: CreateSharedLineDto): Promise<void> {
    await this.shared.createLine(dto)
  }

  @Put('lines')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Change a shared line',
    description:
      'Its name, icon, colour, or its target from a month on (earlier months keep theirs). Session only.',
  })
  @ApiBody({ type: UpdateSharedLineDto })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Unknown line.' })
  async updateLine(@Body() dto: UpdateSharedLineDto): Promise<void> {
    await this.shared.updateLine(dto)
  }

  @Post('lines/end')
  @HttpCode(204)
  @ApiOperation({
    summary: 'End a shared line',
    description: 'From a month on; earlier months keep it. Session only.',
  })
  @ApiBody({ type: EndSharedLineDto })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Unknown line.' })
  async endLine(@Body() dto: EndSharedLineDto): Promise<void> {
    await this.shared.endLine(dto)
  }

  @Put('categories')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Choose the categories of a shared line',
    description:
      'The user’s own expense categories that fill the line, and whether the other reads their operations (off by default). Session only.',
  })
  @ApiBody({ type: MapSharedLineDto })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: 'Not the user’s expense categories.' })
  @ApiNotFoundResponse({ description: 'Unknown line.' })
  async map(@Body() dto: MapSharedLineDto): Promise<void> {
    await this.shared.mapLine(dto)
  }
}
