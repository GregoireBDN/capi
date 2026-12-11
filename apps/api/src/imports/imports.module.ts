import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { CategoriesModule } from '#/categories'
import { RecurringModule } from '#/recurring'
import { SharedBudgetsModule } from '#/shared-budgets'
import { ImportsController } from './imports.controller'
import { ImportsService } from './imports.service'
import { ImportProfilesController } from './profiles/import-profiles.controller'
import { ImportProfilesService } from './profiles/import-profiles.service'
import { FileReadersModule } from './readers/readers.module'

@Module({
  // AuthModule provides JwtGuard; CategoriesModule the categorization rules;
  // RecurringModule the detection run after a commit or an undo;
  // SharedBudgetsModule writes the user's shared months (#562);
  // FileReadersModule the readers other domains register (#974).
  imports: [
    AuthModule,
    CategoriesModule,
    RecurringModule,
    SharedBudgetsModule,
    FileReadersModule,
  ],
  controllers: [ImportsController, ImportProfilesController],
  providers: [ImportsService, ImportProfilesService],
})
export class ImportsModule {}
