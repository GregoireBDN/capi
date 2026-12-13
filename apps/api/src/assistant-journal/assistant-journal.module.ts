import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { AssistantJournalController } from './assistant-journal.controller'
import { AssistantJournalInterceptor } from './assistant-journal.interceptor'
import { AssistantJournalService } from './assistant-journal.service'

/** The assistants' journal (#1058). */
@Module({
  imports: [AuthModule],
  controllers: [AssistantJournalController],
  providers: [AssistantJournalService, AssistantJournalInterceptor],
  exports: [AssistantJournalService, AssistantJournalInterceptor],
})
export class AssistantJournalModule {}
