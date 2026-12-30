import { Module, type OnModuleInit } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { DocumentReaders, FileReadersModule } from '#/imports'
import { payslipReader } from './pdf/payslip.reader'
import { PayslipsController } from './payslips.controller'
import { PayslipsService } from './payslips.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on;
  // FileReadersModule the document readers the payslip reader joins (#974).
  imports: [AuthModule, FileReadersModule],
  controllers: [PayslipsController],
  providers: [PayslipsService],
  exports: [PayslipsService],
})
export class PayslipsModule implements OnModuleInit {
  constructor(private readonly documents: DocumentReaders) {}

  onModuleInit(): void {
    this.documents.register(payslipReader)
  }
}
