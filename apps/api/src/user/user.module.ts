import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { BankConnectionsModule } from '#/bank-connections'
import { DocumentsModule } from '#/documents'
import { ProfileController } from '#/user/profile.controller'
import { UserService } from '#/user/user.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule, DocumentsModule, BankConnectionsModule],
  controllers: [ProfileController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
