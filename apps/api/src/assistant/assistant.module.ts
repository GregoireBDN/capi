import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { BudgetsModule } from '#/budgets'
import { DashboardModule, TodosModule } from '#/dashboard'
import { EnvelopesModule } from '#/envelopes'
import { ForecastModule } from '#/forecast'
import { ContactsService, LinkedService } from '#/owed'
import { RecurringModule } from '#/recurring'
import { TransactionsModule } from '#/transactions'
import { AnswerBook } from './answers/answer-book'
import { PlanAnswers } from './answers/plan.answers'
import { SpendingAnswers } from './answers/spending.answers'
import { WorthAnswers } from './answers/worth.answers'
import { AssistantController } from './assistant.controller'
import { AssistantService } from './assistant.service'

@Module({
  imports: [
    AuthModule,
    BudgetsModule,
    DashboardModule,
    EnvelopesModule,
    ForecastModule,
    RecurringModule,
    TodosModule,
    TransactionsModule,
  ],
  controllers: [AssistantController],
  // Its own `ContactsService`, as fuel has its `LinkedService`: importing
  // `OwedModule` would go past the owed facade.
  providers: [
    AssistantService,
    AnswerBook,
    SpendingAnswers,
    PlanAnswers,
    WorthAnswers,
    ContactsService,
    LinkedService,
  ],
})
export class AssistantModule {}
