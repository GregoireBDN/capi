import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { DocumentsModule } from '#/documents'
import { AdminUsageController } from './admin-usage.controller'
import { AdminUsageService } from './admin-usage.service'
import { AdminUsersController } from './admin-users.controller'
import { AdminUsersService } from './admin-users.service'
import { ExpiredInvitationsJob } from './expired-invitations.job'

/**
 * The admin page (#560): the users of the instance, the testers' figures
 * (#1683); invitations never accepted go by themselves (#759).
 */
@Module({
  imports: [AuthModule, DocumentsModule],
  controllers: [AdminUsersController, AdminUsageController],
  providers: [AdminUsersService, AdminUsageService, ExpiredInvitationsJob],
  exports: [AdminUsageService, ExpiredInvitationsJob],
})
export class AdminModule {}
