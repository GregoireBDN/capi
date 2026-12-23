import { Module, type OnModuleInit } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { CategoriesModule } from '#/categories'
import { RecurringModule } from '#/recurring'
import { SharedBudgetsModule } from '#/shared-budgets'
import {
  ConnectionImports,
  ConnectionImportsModule,
} from './connections/connection-imports'
import { ImportsController } from './imports.controller'
import { ImportsService } from './imports.service'
import { ImportProfilesController } from './profiles/import-profiles.controller'
import { ImportProfilesService } from './profiles/import-profiles.service'
import { FileReadersModule } from './readers/readers.module'

@Module({
  // AuthModule provides JwtGuard; CategoriesModule the categorization rules;
  // RecurringModule the detection run after a commit or an undo;
  // SharedBudgetsModule writes the user's shared months (#562);
  // FileReadersModule the readers other domains register (#974);
  // ConnectionImportsModule what a bank connection read (#1313).
  imports: [
    AuthModule,
    CategoriesModule,
    RecurringModule,
    SharedBudgetsModule,
    FileReadersModule,
    ConnectionImportsModule,
  ],
  controllers: [ImportsController, ImportProfilesController],
  providers: [ImportsService, ImportProfilesService],
})
export class ImportsModule implements OnModuleInit {
  constructor(
    private readonly importsService: ImportsService,
    private readonly connections: ConnectionImports,
  ) {}

  onModuleInit(): void {
    this.connections.use(this.importsService)
  }
}
