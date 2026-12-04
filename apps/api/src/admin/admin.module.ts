import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { AdminUsersController } from './admin-users.controller'
import { AdminUsersService } from './admin-users.service'

/** The admin page (#560): the users of the instance. */
@Module({
  imports: [AuthModule],
  controllers: [AdminUsersController],
  providers: [AdminUsersService],
})
export class AdminModule {}
