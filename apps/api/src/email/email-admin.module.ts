import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { EmailAdminController } from './email-admin.controller'
import { EmailAdminService } from './email-admin.service'

/** The admin's test email (#677); apart from `EmailModule`, which auth needs. */
@Module({
  imports: [AuthModule],
  controllers: [EmailAdminController],
  providers: [EmailAdminService],
})
export class EmailAdminModule {}
