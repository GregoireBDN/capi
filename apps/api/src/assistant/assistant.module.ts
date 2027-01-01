import { Module } from '@nestjs/common'
import { AccountsModule } from '#/accounts'
import { AuthModule } from '#/auth'
import { BudgetsModule } from '#/budgets'
import { DashboardModule, TodosModule } from '#/dashboard'
import { DocumentsModule } from '#/documents'
import { EnvelopesModule } from '#/envelopes'
import { ForecastModule } from '#/forecast'
import { FuelModule } from '#/fuel'
import { CategorySharesService, ContactsService, LinkedService } from '#/owed'
import { PayslipsModule } from '#/payslips'
import { PositionsModule } from '#/positions'
import { RecurringModule } from '#/recurring'
import { SavingsModule } from '#/savings'
import { TransactionsModule } from '#/transactions'
import { YearReviewModule } from '#/year-review'
import { AnswerBook } from './answers/answer-book'
import { CarsAnswers } from './answers/cars.answers'
import { ComingBack } from './answers/coming-back'
import { DocumentsAnswers } from './answers/documents.answers'
import { HoldingsAnswers } from './answers/holdings.answers'
import { OverviewAnswers } from './answers/overview.answers'
import { PayslipsAnswers } from './answers/payslips.answers'
import { PlanAnswers } from './answers/plan.answers'
import { ReviewAnswers } from './answers/review.answers'
import { SpendingAnswers } from './answers/spending.answers'
import { SubscriptionsAnswers } from './answers/subscriptions.answers'
import { TripsAnswers } from './answers/trips.answers'
import { WorthAnswers } from './answers/worth.answers'
import { AssistantController } from './assistant.controller'
import { AssistantService } from './assistant.service'
import { BudgetDrafts } from './drafts/budget.drafts'
import { CancellationDrafts } from './drafts/cancellation.drafts'
import { DebtDrafts } from './drafts/debt.drafts'
import { EnvelopeDrafts } from './drafts/envelope.drafts'
import { FilingDrafts } from './drafts/filing.drafts'
import { OperationDrafts } from './drafts/operation.drafts'
import { RepaymentDrafts } from './drafts/repayment.drafts'
import { ShareDrafts } from './drafts/share.drafts'
import { TripDrafts } from './drafts/trip.drafts'
import { ValueDrafts } from './drafts/value.drafts'
import { WithPerson } from './drafts/with-person'
import { OwnWordsController } from './own-words.controller'
import { OwnWordsService } from './own-words.service'
import { SessionDocuments } from './session-documents'

@Module({
  imports: [
    AccountsModule,
    AuthModule,
    BudgetsModule,
    DashboardModule,
    DocumentsModule,
    EnvelopesModule,
    ForecastModule,
    FuelModule,
    PayslipsModule,
    PositionsModule,
    RecurringModule,
    SavingsModule,
    TodosModule,
    TransactionsModule,
    YearReviewModule,
  ],
  controllers: [AssistantController, OwnWordsController],
  // Its own `ContactsService`, as fuel has its `LinkedService`: importing
  // `OwedModule` would go past the owed facade.
  providers: [
    AssistantService,
    OwnWordsService,
    AnswerBook,
    ComingBack,
    SpendingAnswers,
    PlanAnswers,
    SubscriptionsAnswers,
    WorthAnswers,
    ReviewAnswers,
    HoldingsAnswers,
    PayslipsAnswers,
    DocumentsAnswers,
    TripsAnswers,
    CarsAnswers,
    OverviewAnswers,
    BudgetDrafts,
    EnvelopeDrafts,
    OperationDrafts,
    ShareDrafts,
    RepaymentDrafts,
    CancellationDrafts,
    DebtDrafts,
    FilingDrafts,
    TripDrafts,
    ValueDrafts,
    WithPerson,
    SessionDocuments,
    CategorySharesService,
    ContactsService,
    LinkedService,
  ],
})
export class AssistantModule {}
