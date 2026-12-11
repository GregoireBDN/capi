import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { ModulesController } from './modules.controller'
import { ModulesService } from './modules.service'

@Module({
  imports: [AuthModule],
  controllers: [ModulesController],
  providers: [ModulesService],
})
export class ModulesModule {}
