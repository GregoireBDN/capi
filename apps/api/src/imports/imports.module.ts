import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { CategoriesModule } from '#/categories/categories.module'
import { RecurringModule } from '#/recurring/recurring.module'
import { SharedBudgetsModule } from '#/shared-budgets/shared-budgets.module'
import { ImportsController } from './imports.controller'
import { ImportsService } from './imports.service'
import { ImportProfilesController } from './profiles/import-profiles.controller'
import { ImportProfilesService } from './profiles/import-profiles.service'

@Module({
  // AuthModule provides JwtGuard; CategoriesModule the categorization rules;
  // RecurringModule the detection run after a commit or an undo;
  // SharedBudgetsModule writes the user's shared months (#562).
  imports: [AuthModule, CategoriesModule, RecurringModule, SharedBudgetsModule],
  controllers: [ImportsController, ImportProfilesController],
  providers: [ImportsService, ImportProfilesService],
})
export class ImportsModule {}
