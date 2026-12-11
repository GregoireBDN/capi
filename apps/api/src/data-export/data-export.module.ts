import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { DocumentsModule } from '#/documents'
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
