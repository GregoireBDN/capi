import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { OwedModule } from '#/owed/owed.module'
import { RecurringModule } from '#/recurring/recurring.module'
import { DashboardModule } from '../dashboard.module'
import { TodosController } from './todos.controller'
import { TodosService } from './todos.service'

/**
 * « À faire » (#532): its own module, since it reads money owed and recurring
 * items, which the dashboard module does not import.
 */
@Module({
  imports: [AuthModule, DashboardModule, OwedModule, RecurringModule],
  controllers: [TodosController],
  providers: [TodosService],
})
export class TodosModule {}
