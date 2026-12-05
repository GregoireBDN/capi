import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { NotificationsModule } from '#/notifications/notifications.module'
import { OwedModule } from '#/owed/owed.module'
import { RecurringModule } from '#/recurring/recurring.module'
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
    RecurringModule,
  ],
  controllers: [TodosController],
  providers: [TodosService, TodoReminders],
})
export class TodosModule {}
