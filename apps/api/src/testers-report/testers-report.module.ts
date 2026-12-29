import { Module } from '@nestjs/common'
import { AdminModule } from '#/admin'
import { AuthModule } from '#/auth'
import { FeedbackModule } from '#/feedback'
import { ReportAccessController } from './report-access.controller'
import { ReportAccessService } from './report-access.service'
import { TestersReportController } from './testers-report.controller'
import { TestersReportService } from './testers-report.service'

/** What the testers sent and their figures, read by the owner's Claude (#1701). */
@Module({
  imports: [AuthModule, AdminModule, FeedbackModule],
  controllers: [ReportAccessController, TestersReportController],
  providers: [ReportAccessService, TestersReportService],
})
export class TestersReportModule {}
