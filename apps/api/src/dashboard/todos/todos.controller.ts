import { Controller, Get, UseGuards } from '@nestjs/common'
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { TodosDto } from './todos.dto'
import { TodosService } from './todos.service'

@ApiTags('Dashboard')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('dashboard/todos')
export class TodosController {
  constructor(private readonly todosService: TodosService) {}

  @Get()
  @ApiOperation({
    summary: 'The dashboard’s « À faire »',
    description:
      'What is waiting, most pressing first: bank data older than 7 days (or none yet), last month to close (else the current month’s budget to prepare), transactions to review, transfers that look like a repayment, prepaid renewals to decide, detected recurring items to confirm, investment values to update. Empty when all is done. Read only.',
  })
  @ApiOkResponse({ type: TodosDto })
  todos(): Promise<TodosDto> {
    return this.todosService.todos()
  }
}
