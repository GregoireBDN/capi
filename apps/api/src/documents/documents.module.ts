import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { DocumentStorage } from './document-storage'
import { DocumentsController } from './documents.controller'
import { DocumentsService } from './documents.service'
import { VaultService } from './vault.service'

/**
 * The document vault (#789). `DocumentStorage` is exported for the account
 * deletions, which remove the user's files with their rows.
 */
@Module({
  imports: [AuthModule],
  controllers: [DocumentsController],
  providers: [DocumentStorage, DocumentsService, VaultService],
  exports: [DocumentStorage, DocumentsService, VaultService],
})
export class DocumentsModule {}
