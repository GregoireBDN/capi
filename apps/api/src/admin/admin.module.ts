import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { DocumentsModule } from '#/documents/documents.module'
import { AdminUsersController } from './admin-users.controller'
import { AdminUsersService } from './admin-users.service'
import { ExpiredInvitationsJob } from './expired-invitations.job'

/**
 * The admin page (#560): the users of the instance; invitations never
 * accepted go by themselves (#759).
 */
@Module({
  imports: [AuthModule, DocumentsModule],
  controllers: [AdminUsersController],
  providers: [AdminUsersService, ExpiredInvitationsJob],
  exports: [ExpiredInvitationsJob],
})
export class AdminModule {}
