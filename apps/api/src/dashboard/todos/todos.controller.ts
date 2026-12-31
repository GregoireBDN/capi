import { Controller, Get, UseGuards } from '@nestjs/common'
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth'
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
      'What is waiting, in the order things are done: balances to type, a bank consent to renew, bank data older than 7 days (or none yet), transactions to review, payments captured on the phone, transfers that look like a repayment, prepaid renewals to decide, detected recurring items to confirm, investment values to update, then last month to close (else the current month’s budget to prepare). Empty when all is done. Read only.',
  })
  @ApiOkResponse({ type: TodosDto })
  todos(): Promise<TodosDto> {
    return this.todosService.todos()
  }
}
