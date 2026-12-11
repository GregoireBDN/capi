import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { DriveController } from './drive.controller'
import { DRIVE_FETCH, DriveService } from './drive.service'

/** A file from Google Drive (#898). */
@Module({
  imports: [AuthModule],
  controllers: [DriveController],
  providers: [
    DriveService,
    {
      provide: DRIVE_FETCH,
      useValue: (...args: Parameters<typeof fetch>) => fetch(...args),
    },
  ],
})
export class DriveModule {}
