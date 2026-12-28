import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Put,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard, TokenAccess } from '#/auth'
import { SetUserPhotoDto, UserPhotoDto } from './user-photo.dto'
import { UserPhotoService } from './user-photo.service'

/**
 * The signed-in user's own photo (#1580). No route takes a user id, and a
 * personal access token neither reads nor sets it.
 */
@ApiTags('Profile')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@TokenAccess('none')
@Controller('profile/photo')
export class UserPhotoController {
  constructor(private readonly photos: UserPhotoService) {}

  @Get()
  @ApiOperation({
    summary: 'The photo of the signed-in user',
    description: 'Its JPEG as a data URL, null when the account has none.',
  })
  @ApiOkResponse({ type: UserPhotoDto })
  async get(): Promise<UserPhotoDto> {
    return { image: await this.photos.get() }
  }

  @Put()
  @HttpCode(204)
  @ApiOperation({
    summary: 'Set the photo of the signed-in user',
    description:
      'A square JPEG, cropped and shrunk on the device; its metadata is dropped. Replaces the one before.',
  })
  @ApiBody({ type: SetUserPhotoDto })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({
    description: 'Not a JPEG, not square, or over 48 KiB.',
  })
  set(@Body() dto: SetUserPhotoDto): Promise<void> {
    return this.photos.set(dto.image)
  }

  @Delete()
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove the photo of the signed-in user' })
  @ApiNoContentResponse()
  remove(): Promise<void> {
    return this.photos.remove()
  }
}
