import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common'
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { TokenAccess, CurrentUser, AdminGuard, FreshAuthGuard } from '#/auth'
import { JwtGuard } from '#/auth'
import type { RequestUser } from '#/auth'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { AdminUserDto } from './admin-users.dto'
import { AdminUsersService } from './admin-users.service'

/**
 * Réglages › Utilisateurs (#560): session only, admin only (404 for anyone
 * else). Identity tables, outside the owner's transaction (ADR 0009).
 */
@ApiTags('Admin')
@WithoutOwnerScope()
@Controller('admin/users')
@UseGuards(JwtGuard, AdminGuard)
@TokenAccess('none')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiNotFoundResponse({ description: 'Not an admin, or no such user.' })
@ApiForbiddenResponse({ description: 'Called with an access token.' })
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  @ApiOperation({
    summary: 'Every account of the instance (admin)',
    description:
      'Name, email, state, last sign-in and how many accounts: never an amount or any other data of the user.',
  })
  @ApiOkResponse({ type: [AdminUserDto] })
  list(@CurrentUser() admin: RequestUser): Promise<AdminUserDto[]> {
    return this.users.list(admin.sub)
  }

  @Post(':id/suspend')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Suspend a user (admin)',
    description:
      'They can no longer sign in; their sessions, access tokens and OAuth grants are revoked at once.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  @ApiConflictResponse({
    description: 'Yourself, an admin, or not an active account.',
  })
  async suspend(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.users.suspend(admin.sub, id)
  }

  @Post(':id/reactivate')
  @HttpCode(204)
  @ApiOperation({ summary: 'Lift a suspension (admin)' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'Yourself, an admin, or not suspended.' })
  async reactivate(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.users.reactivate(admin.sub, id)
  }

  @Post(':id/tester')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Count a user among the testers (admin)',
    description:
      'Their time, step and blockages are counted from now on, unless they refuse (#1523). Idempotent.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'Yourself or an admin.' })
  async addTester(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.users.setTester(admin.sub, id, true)
  }

  @Delete(':id/tester')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Take a user off the testers (admin)',
    description:
      'Deletes what was counted with their name; their account stays. Idempotent.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'Yourself or an admin.' })
  async removeTester(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.users.setTester(admin.sub, id, false)
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(FreshAuthGuard)
  @ApiOperation({
    summary: 'Delete a user and all their data (admin)',
    description:
      'Same deletion as their own (#547). Needs a fresh session of the admin.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'Yourself or an admin.' })
  async remove(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.users.remove(admin.sub, id)
  }
}
