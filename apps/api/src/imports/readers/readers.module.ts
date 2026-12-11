import { Module } from '@nestjs/common'
import { DocumentReaders } from './document-readers'

/** The shared registries a module adds its file readers to (#974). */
@Module({
  providers: [DocumentReaders],
  exports: [DocumentReaders],
})
export class FileReadersModule {}
