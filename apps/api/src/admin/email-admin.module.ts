import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { EmailAdminController } from './email-admin.controller'
import { EmailAdminService } from './email-admin.service'

/** The admin's test email (#677); in admin, apart from `EmailModule`, which auth needs (#1151). */
@Module({
  imports: [AuthModule],
  controllers: [EmailAdminController],
  providers: [EmailAdminService],
})
export class EmailAdminModule {}
