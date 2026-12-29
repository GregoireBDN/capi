import { Module } from '@nestjs/common'
import { AccountsModule } from '#/accounts'
import { AuthModule } from '#/auth'
import { BudgetsModule } from '#/budgets'
import { DashboardModule, TodosModule } from '#/dashboard'
import { EnvelopesModule } from '#/envelopes'
import { ForecastModule } from '#/forecast'
import { ContactsService, LinkedService } from '#/owed'
import { RecurringModule } from '#/recurring'
import { SavingsModule } from '#/savings'
import { TransactionsModule } from '#/transactions'
import { YearReviewModule } from '#/year-review'
import { AnswerBook } from './answers/answer-book'
import { ComingBack } from './answers/coming-back'
import { HoldingsAnswers } from './answers/holdings.answers'
import { PlanAnswers } from './answers/plan.answers'
import { ReviewAnswers } from './answers/review.answers'
import { SpendingAnswers } from './answers/spending.answers'
import { SubscriptionsAnswers } from './answers/subscriptions.answers'
import { WorthAnswers } from './answers/worth.answers'
import { AssistantController } from './assistant.controller'
import { AssistantService } from './assistant.service'

@Module({
  imports: [
    AccountsModule,
    AuthModule,
    BudgetsModule,
    DashboardModule,
    EnvelopesModule,
    ForecastModule,
    RecurringModule,
    SavingsModule,
    TodosModule,
    TransactionsModule,
    YearReviewModule,
  ],
  controllers: [AssistantController],
  // Its own `ContactsService`, as fuel has its `LinkedService`: importing
  // `OwedModule` would go past the owed facade.
  providers: [
    AssistantService,
    AnswerBook,
    ComingBack,
    SpendingAnswers,
    PlanAnswers,
    SubscriptionsAnswers,
    WorthAnswers,
    ReviewAnswers,
    HoldingsAnswers,
    ContactsService,
    LinkedService,
  ],
})
export class AssistantModule {}
