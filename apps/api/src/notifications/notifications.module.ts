import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { NotificationsController } from './notifications.controller'
import { NotificationsJob } from './notifications.job'
import { NotificationsService } from './notifications.service'
import { WebPushService } from './web-push.service'

/** Notifications on the phone and by email (#721, epic #727). */
@Module({
  imports: [AuthModule],
  controllers: [NotificationsController],
  providers: [WebPushService, NotificationsService, NotificationsJob],
  exports: [NotificationsService, NotificationsJob],
})
export class NotificationsModule {}
