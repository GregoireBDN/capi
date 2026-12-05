import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { DocumentsModule } from '#/documents/documents.module'
import { DataExportController } from './data-export.controller'
import { DataExportService } from './data-export.service'

/** « Télécharger mes données » (#548). */
@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule, DocumentsModule],
  controllers: [DataExportController],
  providers: [DataExportService],
})
export class DataExportModule {}
