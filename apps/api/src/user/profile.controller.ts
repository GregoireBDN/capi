import { AllowUnverifiedEmail } from '#/auth/decorators/allow-unverified-email.decorator'
import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { CurrentUser } from '#/auth/decorators/current-user.decorator'
import { FreshAuthGuard } from '#/auth/guards/fresh-auth.guard'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { UpdateProfileDto, UserDto } from '#/user/user.dto'
import { type PublicUser } from '#/user/user.schema'
import { UserService } from '#/user/user.service'

/**
 * The signed-in owner's own account (read it with `GET /api/auth/me`). There is deliberately no route taking a
 * user id: every action applies to the session's user only.
 */
@ApiTags('Profile')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('profile')
export class ProfileController {
  constructor(private readonly userService: UserService) {}

  @Patch()
  @ApiOperation({ summary: 'Update the name or theme of the signed-in user' })
  @ApiBody({ type: UpdateProfileDto })
  @ApiOkResponse({ type: UserDto })
  @ApiBadRequestResponse({ description: 'Invalid body.' })
  update(
    @CurrentUser() { sub }: { sub: string },
    @Body() dto: UpdateProfileDto,
  ): Promise<PublicUser> {
    return this.userService.update(sub, dto)
  }

  @Post('privacy-notice')
  @HttpCode(200)
  @ApiOperation({
    summary: "Record that the testers' notice was read (#670)",
    description:
      'Shown once before a first import; read on every device after this. Idempotent: the first date stays.',
  })
  @ApiOkResponse({ type: UserDto })
  markPrivacyNoticeSeen(
    @CurrentUser() { sub }: { sub: string },
  ): Promise<PublicUser> {
    return this.userService.markPrivacyNoticeSeen(sub)
  }

  @Post('terms')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Accept the current terms of use (#761)',
    description:
      'Shown once when the terms changed since the user accepted them (`termsToAccept`). Idempotent: the first date of a version stays.',
  })
  @ApiOkResponse({ type: UserDto })
  acceptTerms(@CurrentUser() { sub }: { sub: string }): Promise<PublicUser> {
    return this.userService.acceptTerms(sub)
  }

  @Delete()
  @HttpCode(204)
  @UseGuards(FreshAuthGuard)
  // Leaving is allowed before the email is verified (#567).
  @AllowUnverifiedEmail()
  @ApiOperation({
    summary: 'Delete the signed-in user account',
    description:
      'Deletes the account and every row it owns, in one transaction (#547). Needs a fresh session: a password or passkey sign-in within the last 5 minutes. Sign-up does not reopen, even when it was the last account.',
  })
  @ApiNoContentResponse()
  @ApiConflictResponse({
    description:
      'The last admin cannot delete their account while other users exist.',
  })
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, or called with an access token.',
  })
  remove(@CurrentUser() { sub }: { sub: string }): Promise<void> {
    return this.userService.remove(sub)
  }
}
