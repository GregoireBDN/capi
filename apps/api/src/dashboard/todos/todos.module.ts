import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { NotificationsModule } from '#/notifications'
import { OwedModule } from '#/owed/owed.module'
import { PositionsModule } from '#/positions'
import { RecurringModule } from '#/recurring'
import { DashboardModule } from '../dashboard.module'
import { TodosController } from './todos.controller'
import { TodoReminders } from './todo-reminders'
import { TodosService } from './todos.service'

/**
 * « À faire » (#532): its own module, since it reads money owed and recurring
 * items, which the dashboard module does not import. Its reminders (#724)
 * plug into the notifications.
 */
@Module({
  imports: [
    AuthModule,
    DashboardModule,
    NotificationsModule,
    OwedModule,
    PositionsModule,
    RecurringModule,
  ],
  controllers: [TodosController],
  providers: [TodosService, TodoReminders],
  exports: [TodosService],
})
export class TodosModule {}
