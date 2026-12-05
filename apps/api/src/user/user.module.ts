import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { DocumentsModule } from '#/documents/documents.module'
import { ProfileController } from '#/user/profile.controller'
import { UserService } from '#/user/user.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule, DocumentsModule],
  controllers: [ProfileController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
